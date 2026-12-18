import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, get } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { resolveOpen, startServer } from '../src/server.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

function status(url, { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const req = get(url, { method, headers }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', reject);
  });
}

test('page package declares no bridge reads and its scripts reach no network', () => {
  assert.deepEqual(pkg.magpie.permissions, []);
  const html = readFileSync(new URL('../page/index.html', import.meta.url), 'utf8');
  assert.match(html, /<script src="_magpie\/bridge\.js"><\/script>/);
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/);
  const boot = readFileSync(new URL('../page/boot.js', import.meta.url), 'utf8');
  assert.doesNotMatch(boot, /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|magpie\.read)\b/);
  const dash = readFileSync(new URL('../page/dashboard.js', import.meta.url), 'utf8');
  for (const m of dash.matchAll(/fetch\(([^,)]+)/g)) {
    assert.match(m[1].trim(), /^api\("/, 'dashboard fetches only its own api/ routes');
  }
});

test('service renders the dashboard with a hashed CSP and a one-time token', async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'tidy-page-'));
  const old = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = tmp;
  const server = await startServer({ port: 0 });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const res = await fetch(`${base}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const csp = res.headers.get('content-security-policy') || '';
    assert.match(csp, /default-src 'none'/);
    assert.match(csp, /script-src 'sha256-/);
    assert.match(csp, /style-src 'sha256-/);
    assert.match(csp, /connect-src 'self' http:\/\/127\.0\.0\.1:\d+/);
    assert.match(csp, /frame-ancestors/);
    const html = await res.text();
    assert.match(html, /globals?|globalThis\.__TIDY__/);
    const token = html.match(/"token":"([^"]+)"/)?.[1];
    assert.ok(token && token.length >= 24);

    // Data routes refuse requests without the token, even from loopback.
    assert.equal(await status(`${base}/api/report`), 403);
    assert.equal(await fetch(`${base}/api/fix`, { method: 'POST', body: '{}' }).then((r) => r.status), 403);
    const report = await fetch(`${base}/api/report`, { headers: { 'x-tidy-token': token } });
    assert.equal(report.status, 200);
    const data = await report.json();
    assert.ok(Array.isArray(data.findings));
    assert.ok(data.inventory);

    // Foreign origins and Host headers are refused.
    assert.equal((await fetch(`${base}/`, { headers: { Origin: 'https://elsewhere.example' } })).status, 403);
    assert.equal(await status(`${base}/`, { headers: { Host: 'elsewhere.example' } }), 403);

    // An opaque sandboxed frame (Origin: null) may preflight with the token header.
    const pre = await fetch(`${base}/api/fix`, { method: 'OPTIONS', headers: { Origin: 'null', 'Access-Control-Request-Headers': 'x-tidy-token' } });
    assert.equal(pre.status, 204);
    assert.equal(pre.headers.get('access-control-allow-origin'), 'null');
    assert.match(pre.headers.get('access-control-allow-headers') || '', /X-Tidy-Token/);
    // A bad fix request with the token fails cleanly without touching config.
    const bad = await fetch(`${base}/api/fix`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-tidy-token': token }, body: JSON.stringify({ kind: 'nope' }) });
    assert.equal(bad.status, 400);
    assert.equal((await bad.json()).ok, false);
    // The page cannot name paths itself, even with a valid token.
    const raw = await fetch(`${base}/api/fix`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tidy-token': token },
      body: JSON.stringify({ kind: 'trash-files', items: [{ path: '/tmp/anything' }] }),
    });
    assert.equal(raw.status, 400);
    assert.equal((await raw.json()).ok, false);
  } finally {
    await new Promise((r) => server.close(r));
    if (old === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = old;
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('a busy port held by Tidy is reused, and another program fails clearly', async () => {
  const owner = await startServer({ port: 0 });
  const port = owner.address().port;
  let reuser;
  try {
    // A second Tidy (an older host still shutting down) waits for the port
    // instead of crashing with an uncaught EADDRINUSE, then binds it for real.
    reuser = await startServer({ port });
    assert.equal(reuser.address().port, port);
    assert.equal(reuser.listening, false);
    await new Promise((resolve) => owner.close(resolve));
    const deadline = Date.now() + 5000;
    while (!reuser.listening && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(reuser.listening, true, 'the waiting Tidy takes the port once it is free');
    assert.equal((await fetch(`http://127.0.0.1:${port}/health`)).status, 200);

    const foreign = createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/plain' });
      res.end('not tidy');
    });
    await new Promise((resolve) => foreign.listen(0, '127.0.0.1', resolve));
    try {
      await assert.rejects(() => startServer({ port: foreign.address().port }), /already in use by another program/);
    } finally {
      await new Promise((resolve) => foreign.close(resolve));
    }
  } finally {
    if (reuser) await new Promise((resolve) => reuser.close(resolve));
  }
});

test('the page can open a listed location and uninstall a plugin, but names no paths itself', async () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'tidy-action-'));
  const oldCfg = process.env.XDG_CONFIG_HOME;
  const oldHome = process.env.HOME;
  process.env.XDG_CONFIG_HOME = tmp;
  process.env.HOME = tmp;
  const cfg = path.join(tmp, 'magpie');
  const pluginDir = path.join(cfg, 'plugins', 'node_modules', '@scope', 'demo');
  mkdirSync(pluginDir, { recursive: true });
  writeFileSync(path.join(pluginDir, 'package.json'), JSON.stringify({ name: '@scope/demo', version: '1.0.0' }));
  const selfDir = path.join(cfg, 'plugins', 'node_modules', 'magpie-tidy');
  mkdirSync(selfDir, { recursive: true });
  writeFileSync(path.join(selfDir, 'package.json'), JSON.stringify({ name: 'magpie-tidy', version: '0.3.4' }));
  writeFileSync(path.join(cfg, 'plugins.json'), JSON.stringify({ plugins: [
    { spec: '@scope/demo@latest' },
    { spec: '@scope/demo@latest' },
    { spec: 'magpie-tidy@0.3.4' },
    { spec: 'github:gandli/magpie-tidy' },
    { spec: './magpie-tidy' },
  ] }));
  const instructionDir = path.join(cfg, 'library', 'instruction-sets');
  mkdirSync(instructionDir, { recursive: true });
  const commandDir = path.join(tmp, '.claude', 'commands');
  mkdirSync(commandDir, { recursive: true });
  const piPluginDir = path.join(tmp, '.pi', 'agent', 'npm', 'node_modules', 'demo');
  mkdirSync(piPluginDir, { recursive: true });
  writeFileSync(path.join(piPluginDir, 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0' }));
  writeFileSync(path.join(tmp, '.pi', 'agent', 'npm', 'package.json'), JSON.stringify({ dependencies: { demo: '1.0.0' } }));
  const claudeDir = path.join(tmp, '.claude', 'plugins', 'market');
  mkdirSync(claudeDir, { recursive: true });
  const dangling = path.join(tmp, '.claude', 'plugins', 'broken-link');
  symlinkSync(path.join(tmp, 'gone-target'), dangling);
  const opened = [];
  const server = await startServer({ port: 0, openPath: async (target) => { opened.push(target); } });
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const html = await fetch(`${base}/`).then((r) => r.text());
    const token = html.match(/"token":"([^"]+)"/)?.[1];
    assert.ok(token);
    const call = (body, withToken = true) => fetch(`${base}/api/action`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(withToken ? { 'x-tidy-token': token } : {}) },
      body: JSON.stringify(body),
    });

    assert.equal((await call({ action: 'open', scope: 'plugin', key: '@scope/demo@latest' }, false)).status, 403);
    const invalid = await fetch(`${base}/api/action`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-tidy-token': token }, body: '{',
    });
    assert.equal(invalid.status, 400);
    const huge = await fetch(`${base}/api/action`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-tidy-token': token },
      body: JSON.stringify({ action: 'open', pad: 'x'.repeat(1 << 20) }),
    });
    assert.equal(huge.status, 413);
    const open = await call({ action: 'open', scope: 'plugin', key: '@scope/demo@latest' });
    assert.equal(open.status, 200);
    assert.deepEqual(opened, [pluginDir]);
    assert.equal((await call({ action: 'open', scope: 'plugin', key: '@scope/missing@1' })).status, 400);
    const raw = await call({ action: 'open', scope: 'plugin', key: '@scope/demo@latest', path: '/etc/hosts' });
    assert.equal(raw.status, 200);
    assert.deepEqual(opened, [pluginDir, pluginDir]);

    const instructionOpen = await call({ action: 'open', scope: 'instruction', key: 'dir' });
    assert.equal(instructionOpen.status, 200);
    assert.equal(opened.at(-1), instructionDir);

    const danglingOpen = await call({ action: 'open', scope: 'finding', key: 'broken-link' });
    assert.equal(danglingOpen.status, 200);
    assert.equal(opened.at(-1), dangling);

    const synthetic = {
      config: cfg,
      inventory: {
        assetDirs: { commands: [{ dir: commandDir, files: ['release'] }] },
        instructions: { dir: instructionDir, libraryPath: path.join(cfg, 'library.json'), rows: [{ id: 'x', path: path.join(instructionDir, 'x.md') }] },
        pi: { root: path.join(tmp, '.pi', 'agent', 'npm'), rows: [{ name: 'demo', path: piPluginDir }] },
        claudePlugins: { root: path.join(tmp, '.claude', 'plugins'), entries: [{ name: 'market', path: claudeDir }] },
      },
    };
    assert.equal(resolveOpen({ scope: 'asset', key: commandDir }, synthetic), commandDir);
    assert.equal(resolveOpen({ scope: 'asset', key: '/etc' }, synthetic), null);
    assert.equal(resolveOpen({ scope: 'instruction', key: path.join(instructionDir, 'x.md') }, synthetic), path.join(instructionDir, 'x.md'));
    assert.equal(resolveOpen({ scope: 'pi', key: piPluginDir }, synthetic), piPluginDir);
    assert.equal(resolveOpen({ scope: 'pi', key: 'not-reported' }, synthetic), null);
    assert.equal(resolveOpen({ scope: 'claude-plugin', key: claudeDir }, synthetic), claudeDir);
    assert.equal(resolveOpen({ scope: 'claude-plugin', key: 'not-reported' }, synthetic), null);

    for (const spec of ['magpie-tidy@0.3.4', 'github:gandli/magpie-tidy', './magpie-tidy']) {
      const self = await call({ action: 'uninstall', spec });
      assert.equal(self.status, 400, `${spec} must not uninstall Tidy`);
    }
    assert.equal(existsSync(selfDir), true);

    const removed = await call({ action: 'uninstall', spec: '@scope/demo@latest' });
    assert.equal(removed.status, 200);
    const data = await removed.json();
    assert.equal(data.ok, true);
    assert.deepEqual(data.changed, ['@scope/demo@latest']);
    assert.equal(existsSync(pluginDir), false);
    const left = JSON.parse(readFileSync(path.join(cfg, 'plugins.json'), 'utf8')).plugins.map((p) => p.spec);
    assert.deepEqual(left, ['magpie-tidy@0.3.4', 'github:gandli/magpie-tidy', './magpie-tidy'], 'every duplicate entry is removed and Tidy stays listed');
    assert.ok(data.report && !data.report.inventory.plugins.rows.some((r) => r.spec === '@scope/demo@latest'));
    assert.equal((await call({ action: 'uninstall', spec: '@scope/demo@latest' })).status, 400);
  } finally {
    await new Promise((r) => server.close(r));
    if (oldCfg === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = oldCfg;
    if (oldHome === undefined) delete process.env.HOME; else process.env.HOME = oldHome;
    rmSync(tmp, { recursive: true, force: true });
  }
});

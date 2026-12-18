// The page's other half: a small server on the loopback address.
//
// magpie opens page/index.html in a sandboxed frame. A page there cannot read
// files or reach the network, so it hands the frame over to this server. The
// dashboard is rendered whole (styles, logic, report and a one-run token
// inlined) so the frame works with an opaque origin and still cannot be read
// by another site. Every data route needs that token, and every request must
// carry this service's own Host.

import { execFile } from "node:child_process";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { lstat, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { scan, isTidySpec } from "./scan.mjs";
import { applyFix, uninstallPlugin } from "./fixes.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const pageDir = path.join(here, "..", "page");
const hash = (source) => `'sha256-${createHash("sha256").update(source).digest("base64")}'`;
const escapeJson = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "cache-control": "no-store", ...headers });
  res.end(body);
}

function sendJson(res, status, value, origin) {
  const headers = { "content-type": "application/json; charset=utf-8" };
  if (origin === "null") headers["access-control-allow-origin"] = "null";
  send(res, status, JSON.stringify(value), headers);
}

function sameToken(header, token) {
  return typeof header === "string" && header.length === token.length && timingSafeEqual(Buffer.from(header), Buffer.from(token));
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

async function body(req, limit = 1 << 20) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      req.resume();
      throw httpError(413, "body too large");
    }
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw httpError(400, "invalid JSON");
  }
}

// The magpie app frames plugin pages from its own window (wails) or its web UI.
const FRAME_ANCESTORS = "'self' wails: http://wails.localhost https://wails.localhost http://127.0.0.1:* http://localhost:*";

const launch = promisify(execFile);

async function revealPath(target) {
  const args = process.platform === "darwin" ? ["-R", target] : process.platform === "win32" ? ["/select,", target] : [target];
  const bin = process.platform === "win32" ? "explorer" : process.platform === "darwin" ? "open" : "xdg-open";
  await launch(bin, args, { timeout: 5000 });
}

// Opening or uninstalling something names a row from the last report; the
// server looks up the path itself, never taking one from the page.
export function resolveOpen(input, report) {
  if (!report || !input || typeof input !== "object") return null;
  const cfg = report.config;
  if (input.scope === "plugin") {
    const row = (report.inventory?.plugins?.rows || []).find((r) => r.spec === input.key && r.installed);
    return row?.path || null;
  }
  if (input.scope === "provider") {
    return (report.inventory?.providers || []).some((p) => p.id === input.key) ? path.join(cfg, "providers.json") : null;
  }
  if (input.scope === "mcp") {
    return (report.inventory?.mcp || []).some((m) => m.name === input.key) ? path.join(cfg, "library.json") : null;
  }
  if (input.scope === "skill") {
    if (input.key === "library") return path.join(cfg, "library.json");
    const dir = (report.inventory?.skills?.dirs || []).find((d) => d.agent === input.key);
    return dir?.dir || null;
  }
  if (input.scope === "disk") {
    if (input.key === "logs") return path.join(cfg, "gateway-conversations");
    if (input.key === "backups") return cfg;
    return null;
  }
  if (input.scope === "asset") {
    const dirs = Object.values(report.inventory?.assetDirs || {}).flat();
    return dirs.find((d) => d.dir === input.key)?.dir || null;
  }
  if (input.scope === "instruction") {
    const info = report.inventory?.instructions;
    if (!info) return null;
    if (input.key === "dir" || input.key === "library") {
      return input.key === "library" ? info.libraryPath : info.dir;
    }
    return (info.rows || []).find((r) => r.path === input.key)?.path || null;
  }
  if (input.scope === "pi") {
    const info = report.inventory?.pi;
    if (!info) return null;
    if (input.key === "__root") return info.root;
    return (info.rows || []).find((r) => r.path === input.key)?.path || null;
  }
  if (input.scope === "claude-plugin") {
    const info = report.inventory?.claudePlugins;
    if (!info) return null;
    if (input.key === "__root") return info.root;
    return (info.entries || []).find((e) => e.path === input.key)?.path || null;
  }
  if (input.scope === "finding") {
    const found = (report.findings || []).find((f) => f.id === input.key);
    const items = found?.items || [];
    const item = input.item ? items.find((i) => i.id === input.item) : items.find((i) => i.path);
    return item?.path || null;
  }
  return null;
}

// What the page asked to run, resolved against the server's own last report.
// The page names a finding or cleanup item id; paths are never accepted.
function resolveFix(input, report) {
  if (!report || !input || typeof input !== "object") return null;
  const wantedIds = Array.isArray(input.picks)
    ? new Set(input.picks.filter((value) => typeof value === "string"))
    : null;
  if (typeof input.findingId === "string") {
    const found = (report.findings || []).find((f) => f.id === input.findingId);
    if (!found?.fix) return null;
    let items = (found.items || []).map((item) => ({ ...item }));
    if (wantedIds) {
      items = items.filter((item) => wantedIds.has(item.id));
      if (!items.length) return null;
    }
    return { kind: found.fix.kind, payload: { items } };
  }
  if (input.kind === "trash-files" && wantedIds) {
    const items = (report.inventory?.cleanup?.items || [])
      .filter((item) => wantedIds.has(item.id))
      .map((item) => ({ path: item.path }));
    if (!items.length) return null;
    return { kind: "trash-files", payload: { items } };
  }
  return null;
}

export function startServer({ port = 3489, openPath = revealPath } = {}) {
  const token = randomBytes(24).toString("base64url");
  let lastReport = null;

  async function renderPage(res, origin) {
    const [html, css, js] = await Promise.all([
      readFile(path.join(pageDir, "dashboard.html"), "utf8"),
      readFile(path.join(pageDir, "dashboard.css"), "utf8"),
      readFile(path.join(pageDir, "dashboard.js"), "utf8"),
    ]);
    const report = await scan();
    lastReport = report;
    const script = `globalThis.__TIDY__ = ${escapeJson({ report, token })};\n${js}`;
    const document = html
      .replace("<!-- tidy styles -->", () => `<style>${css}</style>`)
      .replace("<!-- tidy logic -->", () => `<script>${script}</script>`);
    return send(res, 200, document, {
      "content-type": "text/html; charset=utf-8",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "content-security-policy": `default-src 'none'; script-src ${hash(script)}; style-src ${hash(css)}; connect-src 'self' ${origin}; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors ${FRAME_ANCESTORS}`,
    });
  }

  const server = createServer(async (req, res) => {
    const addr = server.address();
    const host = `127.0.0.1:${addr.port}`;
    const origin = `http://${host}`;
    if (req.headers.host !== host) {
      res.writeHead(403).end();
      return;
    }
    res.setHeader("x-tidy-service", "magpie-tidy");
    const requestOrigin = req.headers.origin;
    if (requestOrigin && requestOrigin !== "null" && requestOrigin !== origin) {
      res.writeHead(403).end();
      return;
    }
    const url = new URL(req.url || "/", origin);
    try {
      if (req.method === "GET" && url.pathname === "/health") {
        return sendJson(res, 200, { ok: true, service: "magpie-tidy" }, requestOrigin);
      }

      if (req.method === "GET" && ["/", "/index.html", "/dashboard.html"].includes(url.pathname)) {
        return await renderPage(res, origin);
      }

      if (req.method === "GET" && (url.pathname === "/icon.svg" || url.pathname === "/favicon.ico")) {
        const svg = await readFile(path.join(pageDir, "icon.svg"), "utf8");
        return send(res, 200, svg, { "content-type": "image/svg+xml" });
      }

      if (req.method === "OPTIONS" && ["/api/fix", "/api/action", "/api/report"].includes(url.pathname)) {
        const method = url.pathname === "/api/report" ? "GET" : "POST";
        const headers = { "access-control-allow-methods": method, "access-control-allow-headers": "Content-Type, X-Tidy-Token", vary: "Origin" };
        if (requestOrigin === "null") headers["access-control-allow-origin"] = "null";
        return send(res, 204, "", headers);
      }

      if (["/api/report", "/api/fix", "/api/action"].includes(url.pathname)) {
        if (!sameToken(req.headers["x-tidy-token"], token)) {
          return sendJson(res, 403, { ok: false, message: { zh: "请从 magpie 的整理页重新打开。", en: "Open this page again from magpie." } }, requestOrigin);
        }
      }

      if (req.method === "GET" && url.pathname === "/api/report") {
        const report = await scan();
        lastReport = report;
        return sendJson(res, 200, report, requestOrigin);
      }

      if (req.method === "POST" && url.pathname === "/api/fix") {
        const input = await body(req);
        const resolved = resolveFix(input, lastReport);
        if (!resolved) {
          return sendJson(
            res,
            400,
            { ok: false, message: { zh: "这份体检结果已经过期，请重新体检后再试。", en: "That checkup is out of date; run the checkup again and retry." } },
            requestOrigin,
          );
        }
        const result = await applyFix(resolved.kind, resolved.payload);
        const report = await scan();
        lastReport = report;
        return sendJson(res, 200, { ...result, report }, requestOrigin);
      }

      if (req.method === "POST" && url.pathname === "/api/action") {
        const input = await body(req);
        const stale = { zh: "这份体检结果已经过期，请重新体检后再试。", en: "That checkup is out of date; run the checkup again and retry." };
        if (input?.action === "open") {
          const target = resolveOpen(input, lastReport);
          if (!target) return sendJson(res, 400, { ok: false, message: stale }, requestOrigin);
          try {
            await lstat(target);
          } catch {
            return sendJson(res, 404, { ok: false, message: { zh: "这个位置已经不存在了。", en: "That location is gone." } }, requestOrigin);
          }
          await openPath(target);
          return sendJson(res, 200, { ok: true, path: target }, requestOrigin);
        }
        if (input?.action === "uninstall") {
          const row = (lastReport?.inventory?.plugins?.rows || []).find((r) => r.spec === input.spec);
          if (!row) return sendJson(res, 400, { ok: false, message: stale }, requestOrigin);
          if (row.self || isTidySpec(row.spec)) {
            return sendJson(res, 400, { ok: false, message: { zh: "整理不能卸载自己。", en: "Tidy cannot uninstall itself." } }, requestOrigin);
          }
          let result;
          try {
            result = await uninstallPlugin(row.spec, row.path);
          } catch (error) {
            if (error.status === 400) {
              return sendJson(res, 400, { ok: false, message: { zh: error.message, en: error.message } }, requestOrigin);
            }
            throw error;
          }
          const report = await scan();
          lastReport = report;
          return sendJson(res, 200, { ...result, report }, requestOrigin);
        }
        return sendJson(res, 400, { ok: false, message: { zh: "不认识这个操作。", en: "Unknown action." } }, requestOrigin);
      }

      return sendJson(res, 404, { ok: false, message: { zh: "没有这个地址。", en: "No such route." } }, requestOrigin);
    } catch (error) {
      if (error.status === 413) {
        res.setHeader("connection", "close");
        return sendJson(res, 413, { ok: false, message: { zh: "请求内容太大了。", en: "Request body too large." } }, requestOrigin);
      }
      if (error.status === 400) {
        return sendJson(res, 400, { ok: false, message: { zh: "请求内容不是有效的 JSON。", en: "Request body is not valid JSON." } }, requestOrigin);
      }
      return sendJson(res, 500, { ok: false, message: { zh: `出错了：${error.message}`, en: `Failed: ${error.message}` } }, requestOrigin);
    }
  });

  return listen(server, port);
}

// A previous magpie host (or an earlier run of this page) may still be
// serving Tidy on our port while it shuts down. Probe the tiny /health route
// instead of / (which runs a full scan), then keep trying to bind in the
// background so this instance takes over as soon as the old one lets go.
async function tidyAnswers(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1500) });
    const ours = res.headers.get("x-tidy-service") === "magpie-tidy";
    await res.arrayBuffer().catch(() => null);
    return ours;
  } catch {
    return false;
  }
}

function bindOnce(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.removeListener("error", onError);
      reject(error);
    };
    server.once("error", onError);
    server.listen(port, "127.0.0.1", () => {
      server.removeListener("error", onError);
      resolve();
    });
  });
}

function retryBind(server, port) {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy || server.listening) return;
    busy = true;
    try {
      await bindOnce(server, port);
      clearInterval(timer);
    } catch {
      // Still owned by the previous Tidy; keep watching.
    } finally {
      busy = false;
    }
  }, 300);
  timer.unref?.();
  return timer;
}

async function listen(server, port) {
  try {
    await bindOnce(server, port);
    return server;
  } catch (error) {
    if (error.code !== "EADDRINUSE" || port === 0) throw error;
    if (await tidyAnswers(port)) {
      const timer = retryBind(server, port);
      return {
        address: () => server.address() || { address: "127.0.0.1", family: "IPv4", port },
        close: (cb) => {
          clearInterval(timer);
          if (server.listening) server.close(cb);
          else if (cb) cb();
        },
        get listening() {
          return server.listening;
        },
      };
    }
    throw new Error(`Port ${port} is already in use by another program; change Tidy's port option in magpie (currently ${port}).`);
  }
}

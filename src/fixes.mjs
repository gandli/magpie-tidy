// The writes scan() promised not to do.
//
// Three rules hold for every fix: it stays inside magpie's config directory,
// it leaves a copy of what it replaced, and it renames instead of deleting —
// a cleaner that eats a config is worse than the mess it found.
//
// The page never sends paths. It names a finding or a cleanup item id from
// the last report, the server looks the path up in its own copy, and every
// helper below checks containment again before touching disk.

import { chmod, copyFile, lstat, mkdir, readFile, realpath, rename, stat, unlink, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { configDir, SECRET_FILES, isTidySpec } from "./scan.mjs";

async function stamp() {
  // Milliseconds still collide when two fixes run in the same tick, and a
  // shared box would then look like one fix's output to the next reader.
  return new Date().toISOString().replace(/[-:.]/g, "") + Math.random().toString(36).slice(2, 6);
}

async function tidyDir(kind) {
  const dir = path.join(configDir(), ".tidy", kind, await stamp());
  await mkdir(dir, { recursive: true });
  return dir;
}

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

function within(root, abs) {
  return abs !== root && abs.startsWith(`${root}${path.sep}`);
}

// Lexical check plus the real parent and real target: neither a symlinked
// parent nor a symlink file may lead outside magpie's config directory.
async function inside(file) {
  const root = path.resolve(configDir());
  const realRoot = await realpath(root).catch(() => root);
  const abs = path.resolve(file);
  if (!within(root, abs)) throw new Error(`${file} is outside ${root}`);
  const parent = await realpath(path.dirname(abs)).catch(() => null);
  if (!parent || !within(realRoot, path.join(parent, path.basename(abs)))) {
    throw new Error(`${file} is outside ${root}`);
  }
  const target = await realpath(abs).catch(() => null);
  if (target && !within(realRoot, target)) throw new Error(`${file} is outside ${root}`);
  return abs;
}

async function writeJson(file, value) {
  const target = await inside(file);
  const keep = await readFile(target, "utf8").catch(() => "");
  const mode = (await stat(target).catch(() => null))?.mode;
  if (keep) {
    const box = await tidyDir("backups");
    await copyFile(target, path.join(box, path.basename(target)));
  }
  const tmp = `${target}.tidy-${process.pid}-${randomBytes(4).toString("hex")}`;
  const perms = mode ? mode & 0o777 : 0o600;
  try {
    await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode: perms, flag: "wx" });
    // A rewrite must not widen a 600 file to the umask's 644.
    if (mode) await chmod(tmp, perms);
    await rename(tmp, target);
  } catch (error) {
    await unlink(tmp).catch(() => {});
    throw error;
  }
}

async function chmod600(list) {
  const changed = [];
  for (const entry of list) {
    const requested = entry.path || path.join(configDir(), path.basename(String(entry.file || "")));
    const file = await inside(requested);
    if (!SECRET_FILES.includes(path.basename(file))) throw new Error(`${path.basename(file)} is not a key file`);
    const info = await lstat(file).catch(() => null);
    if (!info || info.isSymbolicLink()) continue;
    await chmod(file, 0o600);
    changed.push(path.basename(file));
  }
  return changed;
}

async function dropFallbacks() {
  const file = await inside(path.join(configDir(), "providers.json"));
  const parsed = await readJson(file);
  const raw = Array.isArray(parsed) ? parsed : parsed?.providers;
  const items = (Array.isArray(raw) ? raw : []).filter((p) => p && typeof p === "object" && !Array.isArray(p));
  const ids = new Set(items.map((p) => p.id));
  const dropped = [];
  for (const p of items) {
    if (!Array.isArray(p.fallback)) continue;
    const kept = p.fallback.filter((target) => ids.has(String(target).split("/")[0]));
    for (const target of p.fallback) if (!kept.includes(target)) dropped.push(`${p.id} → ${target}`);
    if (kept.length) p.fallback = kept;
    else if (p.fallback.length) delete p.fallback;
  }
  if (!dropped.length) return [];
  await writeJson(file, parsed);
  return dropped;
}

// Only the gateway conversation folder is ever moved by trash-dir; no name
// from the page is accepted, so "../../.ssh" has nowhere to come from.
async function trashDir() {
  const from = await inside(path.join(configDir(), "gateway-conversations"));
  const info = await lstat(from).catch(() => null);
  if (!info) return [];
  const box = await tidyDir("trash");
  await rename(from, path.join(box, path.basename(from)));
  return [`${path.basename(from)} → ${box}`];
}

// Nine .bak files are nine copies of a secret: keep the newest three.
async function trashBackups(keep = 3) {
  const dir = configDir();
  const { readdir } = await import("node:fs/promises");
  const names = (await readdir(dir)).filter((n) => n.includes(".bak"));
  const rows = [];
  for (const name of names) {
    const info = await lstat(path.join(dir, name)).catch(() => null);
    if (info?.isFile()) rows.push({ name, mtime: info.mtimeMs });
  }
  rows.sort((a, b) => b.mtime - a.mtime);
  const doomed = rows.slice(keep);
  if (!doomed.length) return [];
  const box = await tidyDir("trash");
  const moved = [];
  for (const row of doomed) {
    try {
      const from = await inside(path.join(dir, row.name));
      await rename(from, path.join(box, row.name));
      moved.push(row.name);
    } catch {
      /* A row that changed mid-fix is left alone; earlier moves stand. */
    }
  }
  return moved;
}

// Leftovers in node_modules: not loaded by anything, so moving them out is
// reversible and does not change what magpie runs.
async function trashPackages(items) {
  const root = path.join(configDir(), "plugins", "node_modules");
  const realRoot = await realpath(root).catch(() => null);
  if (!realRoot) return [];
  const box = await tidyDir("trash");
  const destRoot = path.join(box, "packages");
  await mkdir(destRoot, { recursive: true });
  const plan = [];
  for (const item of items) {
    const target = String(item?.label || "");
    if (!target || path.isAbsolute(target) || target.includes("..")) continue;
    if (!target.split("/").every((part) => part && !part.startsWith("."))) continue;
    if (target.toLowerCase() === "magpie-tidy") continue;
    const from = path.join(root, target);
    if (!within(root, from)) continue;
    // A scoped folder can itself be a symlink into someone else's directory.
    const parent = await realpath(path.dirname(from)).catch(() => null);
    const resolved = parent ? path.join(parent, path.basename(from)) : null;
    if (!resolved || !within(realRoot, resolved)) continue;
    if (!(await lstat(resolved).catch(() => null))) continue;
    const manifest = await readJson(path.join(resolved, "package.json")).catch(() => null);
    if (manifest?.name === "magpie-tidy") continue;
    const to = path.join(destRoot, target);
    if (!within(destRoot, to)) continue;
    plan.push({ target, from: resolved, to });
  }
  const moved = [];
  for (const row of plan) {
    try {
      await mkdir(path.dirname(row.to), { recursive: true });
      await rename(row.from, row.to);
      moved.push(row.target);
    } catch {
      // A row that changed mid-fix stays where it is; earlier moves stand.
    }
  }
  return moved;
}

// Leftovers that live outside magpie's own folder: instruction-set files, pi
// packages, dangling links, tool homes. Anything under the home directory is
// fair game — the .tidy box itself is not, or a fix would move its own output.
async function trashFiles(items) {
  const home = path.resolve(homedir());
  const realHome = await realpath(home).catch(() => home);
  const realCfg = await realpath(configDir()).catch(() => path.resolve(configDir()));
  const tidyRoot = path.join(realCfg, ".tidy");
  const box = path.join(await tidyDir("trash"), "files");
  await mkdir(box, { recursive: true });
  const moved = [];
  for (const item of items) {
    const raw = String(item.path || "");
    if (!raw) continue;
    const abs = path.resolve(raw);
    if (!within(home, abs)) continue;
    const parent = await realpath(path.dirname(abs)).catch(() => null);
    if (!parent) continue;
    const from = path.join(parent, path.basename(abs));
    if (!within(realHome, from)) continue;
    if (from === tidyRoot || from.startsWith(`${tidyRoot}${path.sep}`)) continue;
    const info = await lstat(from).catch(() => null);
    if (!info) continue;
    let target = path.join(box, path.basename(from));
    for (let n = 1; await lstat(target).catch(() => null); n += 1) target = path.join(box, `${path.basename(from)}-${n}`);
    // rename() moves a symlink itself, so a dangling link goes without touching
    // whatever it once pointed at.
    try {
      await rename(from, target);
      moved.push(path.basename(from));
    } catch {
      // Leave this row alone and keep moving the rest.
    }
  }
  return moved;
}

// Uninstalling a plugin is two writes the page may not make on its own: move
// its package folder into Tidy's trash (recoverable), then drop every matching
// spec from plugins.json (writeJson leaves a backup). If the config write
// fails, the moved folder is put back so neither half stands alone.
export async function uninstallPlugin(spec, dir = "") {
  const bad = (message) => Object.assign(new Error(message), { status: 400 });
  if (isTidySpec(spec)) throw bad("Tidy cannot uninstall itself.");
  if (dir) {
    const manifest = await readJson(path.join(path.resolve(String(dir)), "package.json")).catch(() => null);
    if (manifest?.name === "magpie-tidy") throw bad("Tidy cannot uninstall itself.");
  }
  const file = await inside(path.join(configDir(), "plugins.json"));
  const parsed = await readJson(file);
  if (!Array.isArray(parsed?.plugins)) throw bad("plugins.json has no plugin list.");
  const matches = parsed.plugins.filter((item) => (typeof item === "string" ? item : item?.spec) === spec);
  if (!matches.length) throw bad("That plugin is no longer listed in plugins.json.");
  parsed.plugins = parsed.plugins.filter((item) => (typeof item === "string" ? item : item?.spec) !== spec);

  let moved = [];
  let from = null;
  let to = null;
  if (dir) {
    const root = path.resolve(configDir(), "plugins", "node_modules");
    const realRoot = await realpath(root).catch(() => null);
    const abs = path.resolve(String(dir));
    const parent = await realpath(path.dirname(abs)).catch(() => null);
    const candidate = parent ? path.join(parent, path.basename(abs)) : null;
    if (!realRoot || !candidate || !within(realRoot, candidate)) {
      throw bad("That plugin folder is outside magpie's plugins directory.");
    }
    const info = await lstat(candidate).catch(() => null);
    if (info) {
      const home = path.resolve(homedir());
      const realHome = await realpath(home).catch(() => home);
      const realCfg = await realpath(configDir()).catch(() => path.resolve(configDir()));
      const tidyRoot = path.join(realCfg, ".tidy");
      if (!within(realHome, candidate) || candidate === tidyRoot || candidate.startsWith(`${tidyRoot}${path.sep}`)) {
        throw bad("Refusing to move a plugin outside the home directory.");
      }
      const box = path.join(await tidyDir("trash"), "files");
      await mkdir(box, { recursive: true });
      let target = path.join(box, path.basename(candidate));
      for (let n = 1; await lstat(target).catch(() => null); n += 1) target = path.join(box, `${path.basename(candidate)}-${n}`);
      await rename(candidate, target);
      from = candidate;
      to = target;
      moved = [path.basename(candidate)];
    }
  }

  try {
    await writeJson(file, parsed);
  } catch (error) {
    if (from && to) {
      try {
        await rename(to, from);
      } catch {
        error.message = `${error.message} (the moved plugin folder could not be put back)`;
      }
    }
    throw error;
  }
  return { ok: true, changed: [spec], moved };
}

export async function applyFix(kind, payload = {}) {
  switch (kind) {
    case "chmod":
      return { ok: true, changed: await chmod600(payload.items || []) };
    case "trash-packages":
      return { ok: true, changed: await trashPackages(payload.items || []) };
    case "drop-fallbacks":
      return { ok: true, changed: await dropFallbacks() };
    case "trash-dir":
      return { ok: true, changed: await trashDir() };
    case "trash-backups":
      return { ok: true, changed: await trashBackups(3) };
    case "trash-files":
      return { ok: true, changed: await trashFiles(payload.items || []) };
    case "copy":
      // Nothing to do on disk: the finding is fixed in magpie's own UI.
      return { ok: false, changed: [], message: { zh: "这条要在 magpie 的 MCP 列表里删。", en: "Remove this one in magpie's own MCP list." } };
    default:
      return { ok: false, changed: [], message: { zh: `不认识这个操作：${kind}`, en: `Unknown fix: ${kind}` } };
  }
}

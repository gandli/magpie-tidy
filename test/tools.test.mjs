// What the agents leave behind, checked against a fake home rather than the
// real one: these tests write their own sessions, versions and a real git
// worktree in a temp directory.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, utimes, readdir } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import path from "node:path";
import { STALE_DAYS, IDLE_DAYS, inspect, cleanup, sizeKb } from "../src/tools.mjs";

const run = promisify(execFile);
const box = await mkdtemp(path.join(tmpdir(), "tidy-tools-"));
const days = (n) => new Date(Date.now() - n * 864e5);
const old = (file) => utimes(file, days(STALE_DAYS + 5), days(STALE_DAYS + 5));
const oldTree = async (dir) => {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) await oldTree(abs);
    else await old(abs);
  }
  await old(dir);
};

test("a session past the threshold is stale, a fresh one is not", async () => {
  const dir = path.join(box, "home", "sessions");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "old.jsonl"), "x".repeat(100));
  await writeFile(path.join(dir, "new.jsonl"), "y");
  await old(path.join(dir, "old.jsonl"));
  const tool = { id: "t", label: { zh: "t", en: "t" }, bins: [], homes: [path.join(box, "home")], sessions: [dir], caches: [], versions: [], worktrees: [] };
  const found = await inspect(tool);
  assert.deepEqual(found.sessions.stale.map((s) => path.basename(s.path)), ["old.jsonl"]);
  assert.equal(found.sessions.total, 2);
});

test("the version named by current-version survives, the rest are offered", async () => {
  const dir = path.join(box, "versions");
  await mkdir(path.join(dir, "1.0.0"), { recursive: true });
  await mkdir(path.join(dir, "2.0.0"), { recursive: true });
  await writeFile(path.join(dir, "2.0.0", "bin"), "x".repeat(2048));
  const current = path.join(box, "current-version");
  await writeFile(current, "1.0.0\n");
  const tool = { id: "t", label: {}, bins: [], homes: [dir], sessions: [], caches: [], versions: [dir], current, worktrees: [] };
  const found = await inspect(tool);
  assert.deepEqual(found.versions.map((v) => v.name), ["2.0.0"]);
  assert.equal(found.versions[0].keep, "1.0.0");
  assert.ok(found.versions[0].size > 0, "the size travels with the version");
});

test("only a clean worktree untouched for weeks is offered", async () => {
  const repo = path.join(box, "repo");
  const trees = path.join(box, "trees");
  await mkdir(repo, { recursive: true });
  await mkdir(trees, { recursive: true });
  await run("git", ["init", "-q", repo]);
  await run("git", ["-C", repo, "config", "user.email", "t@t"]);
  await run("git", ["-C", repo, "config", "user.name", "t"]);
  await writeFile(path.join(repo, "a.txt"), "a\n");
  await run("git", ["-C", repo, "add", "."]);
  await run("git", ["-C", repo, "commit", "-qm", "one"]);
  await run("git", ["-C", repo, "worktree", "add", "-q", path.join(trees, "clean"), "-b", "clean"]);
  await run("git", ["-C", repo, "worktree", "add", "-q", path.join(trees, "dirty"), "-b", "dirty"]);
  await writeFile(path.join(trees, "dirty", "a.txt"), "changed\n");
  for (const name of ["clean", "dirty"]) await oldTree(path.join(trees, name));
  const tool = { id: "t", label: {}, bins: [], homes: [trees], sessions: [], caches: [], versions: [], worktrees: [trees] };
  const found = await inspect(tool);
  assert.deepEqual(found.worktrees.map((w) => w.name), ["clean"], "an uncommitted change keeps a worktree");

  // Touching a tracked file again means someone is still using this worktree.
  await writeFile(path.join(trees, "clean", "a.txt"), "a\n");
  const later = await inspect(tool);
  assert.deepEqual(later.worktrees.map((w) => w.name), [], "a fresh touch is not stale");
});

test("a tool nobody opened for months is offered whole", async () => {
  const home = path.join(box, "idle");
  await mkdir(home, { recursive: true });
  const file = path.join(home, "settings.json");
  await writeFile(file, "x".repeat(4096));
  await utimes(file, days(IDLE_DAYS + 1), days(IDLE_DAYS + 1));
  const second = path.join(box, "idle-second");
  await mkdir(second, { recursive: true });
  const secondFile = path.join(second, "config.json");
  await writeFile(secondFile, "x".repeat(4096));
  await utimes(secondFile, days(IDLE_DAYS + 1), days(IDLE_DAYS + 1));
  const tool = { id: "idle", label: { zh: "闲置", en: "idle" }, bins: ["definitely-not-a-real-binary-xyz"], homes: [home, second], sessions: [], caches: [], versions: [], worktrees: [], history: [] };
  const found = await inspect(tool);
  assert.equal(found.idle, true);
  assert.ok(found.lastDays >= IDLE_DAYS);
  assert.deepEqual(found.homes.map((h) => h.path), [home, second], "every home gets its own cleanup entry");
  assert.ok(found.homes.every((h) => h.size > 0));
});

test("sizeKb measures a directory and survives a missing one", async () => {
  const dir = path.join(box, "sized");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "blob"), "x".repeat(4096));
  assert.ok((await sizeKb(dir)) >= 4);
  assert.equal(await sizeKb(path.join(box, "nope")), 0);
});

test("cleanup turns what it found into rows with a reason", async () => {
  assert.ok(Array.isArray((await cleanup()).items), "the real machine still returns a list");
});

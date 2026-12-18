import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, chmod, stat, readFile, readdir, symlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const box = await mkdtemp(path.join(tmpdir(), "tidy-test-"));
const cfg = path.join(box, "magpie");
await mkdir(path.join(cfg, "plugins", "node_modules", "@scope", "dep"), { recursive: true });
await mkdir(path.join(cfg, "gateway-conversations"), { recursive: true });
await mkdir(path.join(box, ".agents", "skills", "orphan-skill"), { recursive: true });
await writeFile(path.join(box, ".agents", "skills", "orphan-skill", "SKILL.md"), "# orphan\n");
process.env.XDG_CONFIG_HOME = box;
process.env.HOME = box;

await writeFile(
  path.join(cfg, "providers.json"),
  JSON.stringify({
    providers: [
      { id: "a", key: "ka", chat: "https://a", fallback: ["gone/model", "a/a"] },
      { id: "b", key: "kb", chat: "https://b" },
    ],
  }),
);
await chmod(path.join(cfg, "providers.json"), 0o644);
await writeFile(path.join(cfg, "plugins.json"), JSON.stringify({ plugins: [{ spec: "@scope/plug@latest" }] }));
await mkdir(path.join(cfg, "plugins", "node_modules", "@scope", "plug"), { recursive: true });
await writeFile(path.join(cfg, "plugins", "node_modules", "@scope", "plug", "package.json"), JSON.stringify({ name: "@scope/plug", version: "1.0.0" }));
await writeFile(path.join(cfg, "plugins", "node_modules", "@scope", "plug", "blob.bin"), "x".repeat(8192));
await writeFile(path.join(cfg, "library.json"), JSON.stringify({ skills: [{ name: "known" }], mcp: [], instructions: { sets: [{ id: "default" }, { id: "kept" }] } }));
await mkdir(path.join(cfg, "library", "instruction-sets"), { recursive: true });
await writeFile(path.join(cfg, "library", "instruction-sets", "kept.md"), "# kept\n");
await writeFile(path.join(cfg, "library", "instruction-sets", "old.md"), "# removed set\n");
await writeFile(path.join(cfg, "gateway-conversations", "one.jsonl"), "x".repeat(2048));
for (const name of ["plugins.json.bak", "providers.json.bak", "logins.json.bak", "settings.json.bak", "old.json.bak"]) {
  await writeFile(path.join(cfg, name), "{}");
}

// pi keeps plugins as npm packages; one declared is absent, one present is
// nobody's dependency.
await mkdir(path.join(box, ".pi", "agent", "npm", "node_modules", "declared"), { recursive: true });
await mkdir(path.join(box, ".pi", "agent", "npm", "node_modules", "stray"), { recursive: true });
await writeFile(
  path.join(box, ".pi", "agent", "npm", "package.json"),
  JSON.stringify({ dependencies: { declared: "1.0.0", absent: "^2.0.0" } }),
);
await writeFile(path.join(box, ".pi", "agent", "npm", "node_modules", "declared", "package.json"), JSON.stringify({ name: "declared", version: "1.0.0" }));
await writeFile(path.join(box, ".pi", "agent", "npm", "node_modules", "stray", "package.json"), JSON.stringify({ name: "stray", version: "0.1.0" }));

// One subagent handed to two agents, and one skill whose copies disagree.
await mkdir(path.join(box, ".claude", "agents"), { recursive: true });
await mkdir(path.join(box, ".codex", "agents"), { recursive: true });
await writeFile(path.join(box, ".claude", "agents", "reviewer.md"), "claude copy\n");
await writeFile(path.join(box, ".codex", "agents", "reviewer.md"), "codex copy\n");
await mkdir(path.join(box, ".claude", "commands"), { recursive: true });
await writeFile(path.join(box, ".claude", "commands", "release.md"), "# release\n");
await mkdir(path.join(box, ".claude", "rules"), { recursive: true });
await writeFile(path.join(box, ".claude", "rules", "style.md"), "# style\n");
await mkdir(path.join(box, ".claude", "plugins", "cache", "demo"), { recursive: true });
await writeFile(path.join(box, ".claude", "plugins", "cache", "demo", "marker.txt"), "x\n");
await mkdir(path.join(box, ".agents", "skills", "shared"), { recursive: true });
await mkdir(path.join(box, ".codex", "skills", "shared"), { recursive: true });
await writeFile(path.join(box, ".agents", "skills", "shared", "SKILL.md"), "one text\n");
await writeFile(path.join(box, ".codex", "skills", "shared", "SKILL.md"), "another text\n");

// A plugin whose folder was deleted but whose link stayed.
await (await import("node:fs/promises")).symlink(path.join(cfg, "plugins", "node_modules", "gone-target"), path.join(cfg, "plugins", "node_modules", "gone-link"));

const { scan, configDir, isTidySpec } = await import("../src/scan.mjs");
const { applyFix, uninstallPlugin } = await import("../src/fixes.mjs");

test("configDir follows XDG_CONFIG_HOME", () => {
  assert.equal(configDir(), cfg);
});

test("scan finds the smells it promises", async () => {
  const report = await scan();
  const ids = new Set(report.findings.map((f) => f.id));
  assert.ok(ids.has("secrets-readable"), "a 644 key file is a finding");
  assert.ok(ids.has("dangling-fallback"), "fallback to a missing provider is a finding");
  assert.ok(ids.has("backup-litter"));
  assert.ok(report.score < 100);
  assert.equal(report.inventory.providers.length, 2);
  assert.equal(report.inventory.plugins.total, 1);
});

test("a scoped plugin's size is measured and an orphan scoped dependency is spotted", async () => {
  const report = await scan();
  const plug = report.inventory.plugins.rows.find((r) => r.name === "@scope/plug");
  assert.ok(plug.size > 0, "du must report the scoped package's real size");
  const orphan = report.findings.find((f) => f.id === "orphan-plugin");
  assert.ok(orphan.items.some((i) => i.label === "@scope/dep"), "the orphan scoped dependency is listed");
});

test("instruction sets: a set without a file and a file without a set", async () => {
  const report = await scan();
  const missing = report.findings.find((f) => f.id === "instruction-missing");
  const leftover = report.findings.find((f) => f.id === "instruction-leftover");
  assert.deepEqual(missing.items.map((i) => i.label), ["default"], "library.json lists it, the folder doesn't have it");
  assert.deepEqual(leftover.items.map((i) => i.label), ["old"], "the folder has a file nobody lists");
  assert.equal(report.inventory.instructions.sets, 2);
});

test("pi packages: declared but missing, installed but undeclared", async () => {
  const report = await scan();
  const missing = report.findings.find((f) => f.id === "pi-missing");
  const extra = report.findings.find((f) => f.id === "pi-extra");
  assert.deepEqual(missing.items.map((i) => i.label), ["absent"]);
  assert.deepEqual(extra.items.map((i) => i.label), ["stray"]);
});

test("one subagent in two agents, one skill that drifted", async () => {
  const report = await scan();
  const dup = report.findings.find((f) => f.id === "asset-duplicate");
  const drift = report.findings.find((f) => f.id === "skill-drift");
  assert.deepEqual(dup.items.map((i) => i.label), ["subagents · reviewer"]);
  assert.deepEqual(drift.items.map((i) => i.label), ["shared"]);
});

test("inventory lists subagents, commands, rules, instructions, Claude Code plugins and pi plugins with paths", async () => {
  const report = await scan();
  const inv = report.inventory;
  const claudeAgents = inv.assetDirs.subagents.find((d) => d.dir === path.join(box, ".claude", "agents"));
  assert.ok(claudeAgents?.files.includes("reviewer"));
  assert.ok(inv.assetDirs.commands.some((d) => d.files.includes("release")));
  assert.ok(inv.assetDirs.rules.some((d) => d.files.includes("style")));
  assert.ok(inv.instructions.rows.some((r) => r.id === "default" && r.present === false && r.path.endsWith("default.md")));
  assert.ok(inv.instructions.rows.some((r) => r.id === "kept" && r.present === true));
  assert.ok(inv.claudePlugins.entries.some((e) => e.name === "cache" && e.dir && e.path === path.join(box, ".claude", "plugins", "cache")));
  const piNames = inv.pi.rows.map((r) => r.name).sort();
  assert.deepEqual(piNames, ["absent", "declared", "stray"]);
  assert.deepEqual(inv.pi.missing, ["absent"]);
  assert.deepEqual(inv.pi.extra, ["stray"]);
  assert.equal(inv.pi.rows.find((r) => r.name === "stray").extra, true);
});

test("a symlink whose target is gone is a broken link", async () => {
  const report = await scan();
  const broken = report.findings.find((f) => f.id === "broken-link");
  assert.deepEqual(broken.items.map((i) => i.label), ["gone-link"]);
});

test("trash-files moves a leftover into the box and keeps a copy", async () => {
  const report = await scan();
  const leftover = report.findings.find((f) => f.id === "instruction-leftover");
  const moved = (await applyFix("trash-files", { items: leftover.items })).changed;
  assert.deepEqual(moved, ["old.md"]);
  await assert.rejects(stat(path.join(cfg, "library", "instruction-sets", "old.md")));
  const boxes = await (await import("node:fs/promises")).readdir(path.join(cfg, ".tidy", "trash"));
  const found = await Promise.all(boxes.map((b) => stat(path.join(cfg, ".tidy", "trash", b, "files", "old.md")).catch(() => null)));
  assert.ok(found.some(Boolean), "the file is in the trash, not gone");
});

test("chmod fix narrows a key file to 600", async () => {
  await applyFix("chmod", { items: [{ file: "providers.json" }] });
  const mode = (await stat(path.join(cfg, "providers.json"))).mode & 0o777;
  assert.equal(mode, 0o600);
});

test("chmod refuses a file that is not a key file", async () => {
  const before = (await stat(path.join(cfg, "library.json"))).mode & 0o777;
  await assert.rejects(() => applyFix("chmod", { items: [{ file: "library.json" }] }), /not a key file/);
  assert.equal((await stat(path.join(cfg, "library.json"))).mode & 0o777, before);
});

test("dropping a fallback keeps the file's mode and the other entries", async () => {
  const changed = (await applyFix("drop-fallbacks")).changed;
  assert.deepEqual(changed, ["a → gone/model"]);
  const data = JSON.parse(await readFile(path.join(cfg, "providers.json"), "utf8"));
  assert.deepEqual(data.providers[0].fallback, ["a/a"]);
  assert.equal((await stat(path.join(cfg, "providers.json"))).mode & 0o777, 0o600);
});

test("backups keep three and move the rest to .tidy", async () => {
  const moved = (await applyFix("trash-backups")).changed;
  assert.equal(moved.length, 2);
  const left = (await (await import("node:fs/promises")).readdir(cfg)).filter((n) => n.includes(".bak"));
  assert.equal(left.length, 3);
});

test("the conversations directory is renamed, not deleted", async () => {
  const changed = (await applyFix("trash-dir", { name: "gateway-conversations" })).changed;
  assert.equal(changed.length, 1);
  await assert.rejects(stat(path.join(cfg, "gateway-conversations")));
  const trash = await (await import("node:fs/promises")).readdir(path.join(cfg, ".tidy", "trash"));
  assert.equal(trash.length, 3, "one box from the leftover, one from the backups, one from the directory");
});

test("trash-dir ignores a name supplied by the page", async () => {
  await mkdir(path.join(cfg, "gateway-conversations"), { recursive: true });
  await writeFile(path.join(cfg, "gateway-conversations", "two.jsonl"), "y");
  const changed = (await applyFix("trash-dir", { name: "../../../outside" })).changed;
  assert.equal(changed.length, 1);
  assert.match(changed[0], /^gateway-conversations → /);
  await assert.rejects(stat(path.join(cfg, "gateway-conversations")));
  assert.equal(await stat(path.join(box, "outside")).catch(() => null), null);
  assert.equal((await readdir(path.join(cfg, ".tidy", "trash"))).length, 4);
});

test("trash-packages moves an orphan scoped dependency to the trash", async () => {
  const changed = (await applyFix("trash-packages", { items: [{ label: "@scope/dep" }] })).changed;
  assert.deepEqual(changed, ["@scope/dep"]);
  await assert.rejects(stat(path.join(cfg, "plugins", "node_modules", "@scope", "dep")));
  const boxes = await readdir(path.join(cfg, ".tidy", "trash"));
  assert.equal(boxes.length, 5);
  const found = await Promise.all(
    boxes.map((b) => stat(path.join(cfg, ".tidy", "trash", b, "packages", "@scope", "dep")).catch(() => null)),
  );
  assert.ok(found.some(Boolean), "the orphan package is in the trash");
});

test("fixes refuse to touch anything outside the config directory", async () => {
  await assert.rejects(async () => applyFix("chmod", { items: [{ path: "/etc/hosts" }] }));
});

test("trash-files refuses a path reached through a symlinked parent", async () => {
  const outside = await mkdtemp(path.join(tmpdir(), "tidy-outside-"));
  try {
    const victim = path.join(outside, "victim.txt");
    await writeFile(victim, "keep me");
    const link = path.join(box, "escape");
    await symlink(outside, link);
    const changed = (await applyFix("trash-files", { items: [{ path: path.join(link, "victim.txt") }] })).changed;
    assert.deepEqual(changed, []);
    assert.equal(await readFile(victim, "utf8"), "keep me");
    assert.ok(await stat(link), "the symlink is left alone");
  } finally {
    await rm(outside, { recursive: true, force: true });
  }
});

test("orphan-skill names each folder and offers a recoverable trash action", async () => {
  const report = await scan();
  const orphan = report.findings.find((f) => f.id === "orphan-skill");
  assert.ok(orphan, "the orphan skill is found");
  assert.equal(orphan.fix?.kind, "trash-files");
  const mine = orphan.items.find((i) => i.path === path.join(box, ".agents", "skills", "orphan-skill"));
  assert.ok(mine, "every orphan has its own full path");
  const moved = (await applyFix("trash-files", { items: [mine] })).changed;
  assert.deepEqual(moved, ["orphan-skill"]);
  await assert.rejects(stat(mine.path));
  const boxes = await readdir(path.join(cfg, ".tidy", "trash"));
  const found = await Promise.all(
    boxes.map((b) => stat(path.join(cfg, ".tidy", "trash", b, "files", "orphan-skill")).catch(() => null)),
  );
  assert.ok(found.some(Boolean), "the orphan skill sits in the trash and can be moved back");
});

test("malformed config entries are skipped instead of sinking the report", async () => {
  const badBox = await mkdtemp(path.join(tmpdir(), "tidy-bad-"));
  const oldXdg = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = badBox;
  const badCfg = path.join(badBox, "magpie");
  try {
    await mkdir(badCfg, { recursive: true });
    await writeFile(path.join(badCfg, "plugins.json"), JSON.stringify({
      plugins: [null, { spec: null }, { spec: 5 }, { spec: "@scope/ok@1.0.0" }],
    }));
    await writeFile(path.join(badCfg, "providers.json"), JSON.stringify({ providers: [null, { id: "p1" }] }));
    await writeFile(path.join(badCfg, "library.json"), JSON.stringify({
      skills: [null, { name: "known" }],
      mcp: [null, { name: "m1" }],
      instructions: { sets: [null, "plain", { id: "i1" }] },
    }));
    const report = await scan();
    assert.deepEqual(report.inventory.plugins.rows.map((r) => r.spec), ["@scope/ok@1.0.0"]);
    assert.equal(report.inventory.providers.length, 1);
    assert.equal(report.inventory.mcp.length, 1);
    assert.equal(report.inventory.skills.library, 1);
    assert.equal(report.inventory.instructions.sets, 2);
  } finally {
    if (oldXdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = oldXdg;
    await rm(badBox, { recursive: true, force: true });
  }
});

test("uninstall refuses an outside folder before changing plugins.json", async () => {
  const file = path.join(cfg, "plugins.json");
  const before = await readFile(file, "utf8");
  await assert.rejects(() => uninstallPlugin("@scope/plug@latest", "/tmp"), /outside magpie's plugins directory/);
  assert.equal(await readFile(file, "utf8"), before);
});

test("uninstall refuses Tidy's own non-npm spec forms", async () => {
  await assert.rejects(() => uninstallPlugin("github:gandli/magpie-tidy"), /cannot uninstall itself/);
  await assert.rejects(() => uninstallPlugin("./magpie-tidy"), /cannot uninstall itself/);
});

test("Tidy recognizes itself without claiming scoped namesakes", () => {
  for (const spec of [
    "magpie-tidy", "magpie-tidy@0.3.4", "npm:magpie-tidy@latest",
    "github:gandli/magpie-tidy", "github:gandli/Magpie-Tidy", "github:gandli/magpie-tidy@v1",
    "./magpie-tidy", "../magpie-tidy", "/tmp/magpie-tidy/",
  ]) assert.equal(isTidySpec(spec), true, spec);
  for (const spec of [
    "@scope/magpie-tidy@1.2.3", "github:someone/magpie-tidy@v1", "magpie-tidy-extra", "other",
  ]) assert.equal(isTidySpec(spec), false, spec);
});

test("uninstall refuses a renamed local clone whose manifest is Tidy", async () => {
  const dir = path.join(cfg, "plugins", "node_modules", "my-tidy");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "package.json"), JSON.stringify({ name: "magpie-tidy", version: "0.3.4" }));
  const before = await readFile(path.join(cfg, "plugins.json"), "utf8");
  await assert.rejects(() => uninstallPlugin("./my-tidy", dir), /cannot uninstall itself/);
  assert.equal(await readFile(path.join(cfg, "plugins.json"), "utf8"), before);
  await rm(dir, { recursive: true, force: true });
});

test("trash-packages never moves Tidy's own package", async () => {
  const own = path.join(cfg, "plugins", "node_modules", "magpie-tidy");
  await mkdir(own, { recursive: true });
  await writeFile(path.join(own, "package.json"), JSON.stringify({ name: "magpie-tidy", version: "0.3.4" }));
  const changed = (await applyFix("trash-packages", { items: [{ label: "magpie-tidy" }] })).changed;
  assert.deepEqual(changed, []);
  assert.ok(await stat(path.join(own, "package.json")));
  await rm(own, { recursive: true, force: true });
});

test("trash-packages refuses a package reached through a symlinked scope", async () => {
  const outside = await mkdtemp(path.join(tmpdir(), "tidy-scope-"));
  try {
    await mkdir(path.join(outside, "victim"), { recursive: true });
    await writeFile(path.join(outside, "victim", "keep.txt"), "keep");
    const scope = path.join(cfg, "plugins", "node_modules", "@evil");
    await symlink(outside, scope);
    const changed = (await applyFix("trash-packages", { items: [{ label: "@evil/victim" }] })).changed;
    assert.deepEqual(changed, []);
    assert.equal(await readFile(path.join(outside, "victim", "keep.txt"), "utf8"), "keep");
    await rm(scope, { force: true });
  } finally {
    await rm(outside, { recursive: true, force: true });
  }
});

test("drop-fallbacks tolerates malformed provider entries", async () => {
  const oddBox = await mkdtemp(path.join(tmpdir(), "tidy-prov-"));
  const oldXdg = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = oddBox;
  const oddCfg = path.join(oddBox, "magpie");
  try {
    await mkdir(oddCfg, { recursive: true });
    await writeFile(path.join(oddCfg, "providers.json"), JSON.stringify({
      providers: [null, 5, { id: "a", fallback: ["gone/x", "a/y"] }],
    }));
    const dropped = (await applyFix("drop-fallbacks")).changed;
    assert.deepEqual(dropped, ["a → gone/x"]);
    const saved = JSON.parse(await readFile(path.join(oddCfg, "providers.json"), "utf8"));
    assert.deepEqual(saved.providers[2].fallback, ["a/y"]);
  } finally {
    if (oldXdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = oldXdg;
    await rm(oddBox, { recursive: true, force: true });
  }
});

test("scan marks a renamed local clone as Tidy itself", async () => {
  const cloneBox = await mkdtemp(path.join(tmpdir(), "tidy-clone-"));
  const oldXdg = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = cloneBox;
  const cloneCfg = path.join(cloneBox, "magpie");
  try {
    const dir = path.join(cloneCfg, "plugins", "node_modules", "my-tidy");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "package.json"), JSON.stringify({ name: "magpie-tidy", version: "0.3.4" }));
    await writeFile(path.join(cloneCfg, "plugins.json"), JSON.stringify({ plugins: [{ spec: "./my-tidy" }] }));
    const report = await scan();
    assert.equal(report.inventory.plugins.rows[0].self, true);
  } finally {
    if (oldXdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = oldXdg;
    await rm(cloneBox, { recursive: true, force: true });
  }
});

const params = new URLSearchParams(location.search);
const tokens = new URLSearchParams(location.hash.slice(1));
const lang = (params.get("lang") || navigator.language || "zh").toLowerCase();
const en = lang.startsWith("en");

const HTML = document.documentElement;
if (params.get("theme") === "dark") HTML.dataset.theme = "dark";
for (const [key, value] of tokens) {
  if (/^[a-zA-Z]+$/.test(key) && typeof value === "string" && value.length < 200) {
    HTML.style.setProperty(`--${key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`, value);
  }
}

const T = {
  tidy: en ? "Tidy" : "整理",
  tabFindings: en ? "Checkup" : "体检",
  tabCleanup: en ? "Clean up" : "清理",
  tabInventory: en ? "Inventory" : "清单",
  rescan: en ? "Run the checkup again" : "重新体检",
  justNow: en ? "checked just now" : "刚刚检查",
  keys: (n) => (en ? `${n} key${n === 1 ? "" : "s"}` : `${n} 把密钥`),
  days: (n) => (en ? `${n} day${n === 1 ? "" : "s"}` : `${n} 天`),
  free: en ? "local checks, no token spent" : "本地检查不花 token",
  scanning: en ? "Checking…" : "正在体检…",
  clean: en ? "All clean" : "很干净",
  problems: (n) => (en ? `${n} problem${n === 1 ? "" : "s"}` : `${n} 个问题`),
  suggestions: (n) => (en ? `${n} suggestion${n === 1 ? "" : "s"}` : `${n} 条建议`),
  catProblems: en ? "Needs a look" : "需要处理",
  catProblemsSub: (n) => (n ? (en ? "the first few:" : "") : en ? "nothing pending" : "没有待处理的"),
  catCleanup: en ? "Can be cleaned" : "可以清理",
  catCleanupSub: (n, size) => (n ? (en ? `${n} item(s) · ${size} to the trash` : `${n} 项 · ${size} 可移到回收站`) : en ? "nothing to clean up" : "没有可清理的"),
  catSuggestions: en ? "Small suggestions" : "建议",
  catSuggestionsSub: (n) => (n ? (en ? "low priority, safe to ignore" : "不影响使用，可以忽略") : en ? "no advice" : "没有建议"),
  writing: en ? "Findings" : "发现",
  cleanup: en ? "Clean up" : "清理",
  cleanupMeta: (n) => (en ? `${n} item(s) that an agent left behind` : `agent 留下的 ${n} 项东西`),
  cleanupNone: en ? "Nothing to clean up." : "没有可清理的东西。",
  inventory: en ? "Inventory" : "清单",
  inventoryMeta: (n) => (en ? `${n} thing(s) counted` : `共 ${n} 件在册`),
  invDescPlugins: en
    ? "Plugins installed in magpie: they add tools, pages or model entries. Click one to see what it is and where it came from."
    : "装在 magpie 里的插件：用来扩展工具、页面或模型入口。点一条看它是什么、从哪来。",
  invDescProviders: en
    ? "Providers are where magpie gets models from. Each row is one configured source and how many keys it holds."
    : "供应商是 magpie 取模型的地方；每一行是一份来源配置，以及它带着几把密钥。",
  invDescMcp: en
    ? "MCP servers registered for agents. They come with a plugin or were added by hand."
    : "注册给 agent 使用的 MCP 服务器；有的是插件带来的，有的是手动加的。",
  invDescSkills: en
    ? "A skill is an instruction pack for agents. magpie keeps its own copy and links it into each agent's skill folder."
    : "技能是给 agent 的操作说明包。magpie 自己存一份，再链接到各个 agent 的技能目录里。",
  invDescDisk: en
    ? "Records and backups magpie has left on this disk. Click a row to see where they live."
    : "magpie 留在本机磁盘上的运行记录和备份。点开一条可以看到它们放在哪里。",
  claudePlugins: en ? "Claude Code plugins" : "Claude Code 插件",
  piPlugins: en ? "pi plugins" : "pi 插件",
  subagents: en ? "Subagents" : "子代理",
  commands: en ? "Slash commands" : "斜杠命令",
  rules: en ? "Rules" : "规则",
  instructions: en ? "Instructions" : "指令",
  invDescClaude: en
    ? "Plugins and marketplace files under ~/.claude/plugins for Claude Code."
    : "Claude Code 放在 ~/.claude/plugins 下的插件和插件市场文件。",
  invDescPi: en
    ? "Packages pi loads as plugins, declared in ~/.pi/agent/npm/package.json."
    : "pi 作为插件加载的包，声明在 ~/.pi/agent/npm/package.json 里。",
  invDescSubagents: en
    ? "Subagent definitions kept in magpie's library or each agent's own agents folder."
    : "保存在 magpie 技能库或各个 agent 自己目录里的子代理定义。",
  invDescCommands: en
    ? "Slash-command files that each agent loads as custom commands."
    : "各个 agent 当作自定义命令加载的斜杠命令文件。",
  invDescRules: en
    ? "Rule files agents read to follow project conventions."
    : "agent 读取来遵循项目约定的规则文件。",
  invDescInstructions: en
    ? "Instruction sets magpie keeps in library/instruction-sets and links to agents."
    : "magpie 存在 library/instruction-sets 并链接给 agent 的指令集。",
  noneFound: en ? "Nothing here yet." : "这里还没有发现。",
  noneFoundDesc: en ? "No files or packages in this category on this machine." : "这台机器上这个分类里暂时没有文件或包。",
  dStatus: en ? "Status" : "状态",
  dSource: en ? "Source" : "来源",
  dWant: en ? "Declared" : "声明要求",
  dExtra: en ? "Extra" : "多余",
  missing: en ? "missing" : "缺文件",
  libraryRow: en ? "library" : "技能库",
  fileRow: en ? "file" : "文件",
  notInstalled: en ? "not installed" : "没装上",
  off: en ? "off" : "已停用",
  wanted: en ? "wanted" : "想要",
  fromPlugin: en ? "from plugin" : "插件自带",
  models: en ? "models" : "个模型",
  localOnly: en ? "local only" : "仅本机",
  yes: en ? "yes" : "是",
  cleanupGroup: (name) => en
    ? `What ${name} left behind: old caches, versions and sessions. Tick any row to move it to the trash.`
    : `${name} 留下的旧缓存、旧版本和旧会话；勾选一条或几条，再移到回收站。`,
  dName: en ? "Name" : "名称",
  dPackage: en ? "Package" : "包名",
  dSpec: en ? "Spec" : "配置写法",
  dWhere: en ? "Location" : "位置",
  dWhat: en ? "What it is" : "这是什么",
  dId: en ? "ID" : "标识",
  dChat: en ? "Endpoint" : "接口地址",
  dKeys: en ? "Keys" : "密钥数量",
  dModels: en ? "Models" : "模型数量",
  dFallback: en ? "Fallback" : "兜底顺序",
  dFrom: en ? "Source" : "来源",
  dTransport: en ? "Transport" : "连接方式",
  dUrl: en ? "URL" : "地址",
  dCommand: en ? "Command" : "启动命令",
  dAgents: en ? "Agents" : "给哪些 agent",
  dLocal: en ? "Local only" : "仅本机",
  dSeen: en ? "Seen by agents" : "被 agent 用过",
  dHowMany: en ? "Count" : "数量",
  dSize: en ? "Size" : "大小",
  dFiles: en ? "Files" : "文件",
  dVersion: en ? "Version" : "版本",
  kinds: { cache: en ? "cache" : "缓存", session: en ? "session" : "会话", version: en ? "old version" : "旧版本", worktree: "worktree", tool: en ? "unused tool" : "闲置工具" },
  all: en ? "All" : "全选",
  none: en ? "None" : "全不选",
  picked: (n, size) => (en ? `${n} item(s) · ${size}` : `已选 ${n} 项 · ${size}`),
  move: en ? "Move to the trash" : "移到回收站",
  askMove: (n, size) =>
    en
      ? `Move ${n} item(s) (${size}) into ~/.config/magpie/.tidy/trash/? Nothing is deleted; a move can be undone.`
      : `把 ${n} 项（${size}）挪进 ~/.config/magpie/.tidy/trash/？不会删除，想恢复可以搬回来。`,
  nothingPicked: en ? "Tick something first." : "先勾选要清的。",
  more: (n) => (en ? `show ${n} more` : `还有 ${n} 条`),
  moreRows: (n) => (en ? `Show ${n} more` : `展开其余 ${n} 条`),
  less: en ? "show less" : "收起",
  plugins: en ? "Plugins" : "插件",
  providers: en ? "Providers" : "供应商",
  mcp: "MCP",
  skills: en ? "Skills" : "技能",
  disk: en ? "Disk" : "磁盘",
  working: en ? "Working…" : "处理中…",
  fixed: (n) => (en ? `${n} change(s) saved.` : `已改动 ${n} 处。`),
  failed: (m) => (en ? `Failed: ${m}` : `失败：${m}`),
  unreachable: en ? "Cannot reach the Tidy server." : "连不上整理的本地服务。",
  apply: en ? "Apply fix" : "应用修改",
  applied: en ? "Applied" : "已修改",
  ignore: en ? "Ignore" : "忽略",
  unignore: en ? "Undo ignore" : "不再忽略",
  backupHint: en ? "The file is backed up before the change; it can be undone." : "改之前会备份原文件，随时可以撤销。",
  openWhere: en ? "Show in Finder" : "在访达中显示",
  opened: en ? "Shown in Finder." : "已在访达中显示。",
  uninstall: en ? "Uninstall plugin" : "卸载插件",
  removeEntry: en ? "Remove from list" : "从列表移除",
  askUninstall: (name) => (en ? `Uninstall ${name}? Its files go to Tidy's trash and magpie stops loading it after a restart.` : `卸载 ${name}？插件文件会移到 Tidy 的回收站，重启 magpie 后不再加载。`),
  askRemoveEntry: (name) => (en ? `Remove ${name} from the plugin list?` : `把 ${name} 从插件列表里移除？`),
  items: (n) => (en ? `${n} item(s)` : `${n} 项`),
  noFindings: en ? "Checked and found nothing wrong." : "没有发现问题，这台机器挺干净。",
  gatewayLogs: en ? "Gateway conversations" : "网关对话记录",
  backups: en ? "Backup files" : "备份文件",
};

const $ = (id) => document.getElementById(id);
const pick = (value) => {
  if (value && typeof value === "object") {
    const chosen = en ? value.en ?? value.zh : value.zh ?? value.en;
    return chosen == null ? "" : String(chosen);
  }
  return String(value ?? "");
};
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const mb = (bytes) => {
  if (!bytes) return "0 B";
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.round(bytes / 1e3)} kB`;
};

const api = (path) => new URL(`api/${path}`, location.href).href;
let report = globalThis.__TIDY__?.report ?? null;
let token = globalThis.__TIDY__?.token ?? "";
let busy = false;
const applied = new Set();
const dismissed = new Set();
const open = new Set();
const picked = new Set();
const expandedLists = new Set();
const expandedGroups = new Set();
const ROW_LIMIT = 6;
const GROUP_LIMIT = 6;

function toast(text) {
  const box = $("toast");
  box.textContent = text;
  box.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { box.hidden = true; }, 3600);
}

function labels() {
  document.documentElement.lang = en ? "en" : "zh-CN";
  $("brand").textContent = T.tidy;
  $("tab-findings-label").textContent = T.tabFindings;
  $("tab-cleanup-label").textContent = T.tabCleanup;
  $("tab-inventory-label").textContent = T.tabInventory;
  $("rescan").title = T.rescan;
  $("rescan").setAttribute("aria-label", T.rescan);
  $("writing-title").textContent = T.writing;
  $("none").textContent = T.noFindings;
  $("cleanup-head").textContent = T.cleanup;
  $("cleanup-none").textContent = T.cleanupNone;
  $("inv-head").textContent = T.inventory;
  $("inv-plugins").textContent = T.plugins;
  $("inv-providers").textContent = T.providers;
  $("inv-mcp").textContent = T.mcp;
  $("inv-skills").textContent = T.skills;
  $("inv-disk").textContent = T.disk;
  $("desc-plugins").textContent = T.invDescPlugins;
  $("desc-providers").textContent = T.invDescProviders;
  $("desc-mcp").textContent = T.invDescMcp;
  $("desc-skills").textContent = T.invDescSkills;
  $("desc-disk").textContent = T.invDescDisk;
  $("inv-claude").textContent = T.claudePlugins;
  $("inv-pi").textContent = T.piPlugins;
  $("inv-subagents").textContent = T.subagents;
  $("inv-commands").textContent = T.commands;
  $("inv-rules").textContent = T.rules;
  $("inv-instructions").textContent = T.instructions;
  $("desc-claude").textContent = T.invDescClaude;
  $("desc-pi").textContent = T.invDescPi;
  $("desc-subagents").textContent = T.invDescSubagents;
  $("desc-commands").textContent = T.invDescCommands;
  $("desc-rules").textContent = T.invDescRules;
  $("desc-instructions").textContent = T.invDescInstructions;
  $("pick-go").textContent = T.move;
  document.title = T.tidy;
}

const severity = (f) => f.severity === "high" || f.severity === "medium";

function stats() {
  const findings = report?.findings ?? [];
  const problems = findings.filter(severity);
  const suggestions = findings.filter((f) => !severity(f));
  const items = report?.inventory?.cleanup?.items ?? [];
  const bytes = items.reduce((n, i) => n + i.size, 0);
  return { problems, suggestions, items, bytes };
}

function renderHero() {
  const { problems, suggestions } = stats();
  const visibleProblems = problems.filter((f) => !applied.has(f.id) && !dismissed.has(f.id)).length;
  $("headline").textContent = !problems.length && !suggestions.length
    ? T.clean
    : `${T.problems(visibleProblems)} · ${T.suggestions(suggestions.length - suggestions.filter((f) => dismissed.has(f.id)).length)}`;
  const when = report?.at ? new Date(report.at).toLocaleString(lang) : T.justNow;
  $("meta").textContent = `${when} · ${T.free}`;
}

const NS = "http://www.w3.org/2000/svg";
function icon(paths) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 20 20");
  svg.setAttribute("aria-hidden", "true");
  for (const d of paths) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}

function renderCategories() {
  const { problems, suggestions, items, bytes } = stats();
  const host = $("categories");
  const rows = [
    {
      glyph: icon(["M10 17s-5.5-3.3-5.5-7.8A5.5 5.5 0 0 1 10 3.7a5.5 5.5 0 0 1 5.5 5.5C15.5 13.7 10 17 10 17Z", "M7.6 9.6h4.8M10 7.2v4.8"]),
      title: T.catProblems,
      sub: problems.length ? problems.slice(0, 3).map((f) => pick(f.title)).join(en ? ", " : "、") : T.catProblemsSub(0),
      count: problems.filter((f) => !applied.has(f.id) && !dismissed.has(f.id)).length,
      go: "problems",
    },
    {
      glyph: icon(["M4 6h12l-1 10H5L4 6Z", "M3 6h14M8 6V4h4v2"]),
      title: T.catCleanup,
      sub: T.catCleanupSub(items.length, mb(bytes)),
      count: items.length,
      go: "cleanup",
    },
    {
      glyph: icon(["M10 3.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z", "M10 6.5v4l2.6 1.6"]),
      title: T.catSuggestions,
      sub: T.catSuggestionsSub(suggestions.length),
      count: suggestions.filter((f) => !dismissed.has(f.id)).length,
      go: "suggestions",
    },
  ];
  host.replaceChildren(
    ...rows.map((r) => {
      const btn = el("button", "group-row");
      btn.type = "button";
      const glyph = el("span", "glyph");
      glyph.append(r.glyph);
      const text = el("span", "gtext");
      text.append(el("span", "gtitle", r.title), el("span", "gsub", r.sub));
      const count = el("span", `gcount${r.count ? "" : " zero"}`, r.count ? String(r.count) : "—");
      btn.append(glyph, text, count, el("span", "chev", "›"));
      btn.addEventListener("click", () => goCategory(r.go));
      return btn;
    }),
  );
}

function evidence(f) {
  const list = el("ul", "evidence");
  if (f.items?.length > 5) list.classList.add("more");
  for (const item of f.items ?? []) {
    const li = el("li");
    li.append(el("span", "gutter", "·"), el("span", "l", pick(item.label)), el("span", "x", pick(item.extra)));
    if (item.path) li.title = item.path;
    list.append(li);
  }
  const wrap = el("div");
  wrap.append(list);
  if ((f.items?.length ?? 0) > 5) {
    const toggle = el("button", null, T.more(f.items.length - 5));
    toggle.type = "button";
    toggle.addEventListener("click", () => {
      const opened = list.classList.toggle("open");
      toggle.textContent = opened ? T.less : T.more(f.items.length - 5);
    });
    const row = el("div", "more-row");
    row.append(toggle);
    wrap.append(row);
  }
  return wrap;
}

function findingGlyph(f) {
  return severity(f)
    ? icon(["M10 3.4 17.2 15.7a1 1 0 0 1-.86 1.5H3.66a1 1 0 0 1-.86-1.5L10 3.4Z", "M10 8v3.2", "M10 13.7h.01"])
    : icon(["M7.5 11.4a4.3 4.3 0 1 1 5 0c-.4.5-.6 1.1-.6 1.9H8.1c0-.8-.2-1.4-.6-1.9Z", "M8.2 15.7h3.6"]);
}

function findingRow(f) {
  const problem = severity(f);
  const level = problem ? (f.severity === "high" ? "high" : "medium") : "suggest";
  const item = el("article", `finding ${problem ? "problem" : "suggest"} ${level}`);
  item.dataset.id = f.id;
  item.dataset.kind = problem ? "problems" : "suggestions";
  if (applied.has(f.id)) item.classList.add("done");
  if (open.has(f.id)) item.classList.add("open");

  const row = el("button", "finding-row");
  row.type = "button";
  const glyph = el("span", "finding-icon");
  glyph.append(findingGlyph(f));
  const main = el("span", "finding-main");
  const firstExtra = f.items?.length ? pick(f.items[0].extra) : "";
  const sub = f.items?.length ? `${T.items(f.items.length)} · ${pick(f.items[0].label)}${firstExtra ? ` ${firstExtra}` : ""}` : "";
  main.append(el("span", "finding-title", pick(f.title)), el("span", "where", sub));
  row.append(glyph, main);
  if (applied.has(f.id)) row.append(el("span", "finding-state", `✓ ${T.applied}`));
  row.append(el("span", "chev"));
  row.addEventListener("click", () => {
    if (open.has(f.id)) open.delete(f.id);
    else open.add(f.id);
    renderFindings();
  });

  const body = el("div", "finding-body");
  body.append(el("p", "finding-detail", pick(f.detail)));
  if (f.items?.length) body.append(evidence(f));
  const actions = el("div", "actions");
  if (f.fix && !applied.has(f.id) && !dismissed.has(f.id)) {
    const apply = el("button", "btn primary", T.apply);
    apply.type = "button";
    apply.addEventListener("click", () => runFix(f, apply));
    actions.append(apply);
  }
  if ((f.items || []).some((item) => item.path)) {
    const open = el("button", "btn", T.openWhere);
    open.type = "button";
    open.addEventListener("click", () => act({ action: "open", scope: "finding", key: f.id }, open));
    actions.append(open);
  }
  const ignore = el("button", "btn", dismissed.has(f.id) ? T.unignore : T.ignore);
  ignore.type = "button";
  ignore.addEventListener("click", () => {
    if (dismissed.has(f.id)) dismissed.delete(f.id);
    else dismissed.add(f.id);
    render();
  });
  actions.append(ignore);
  body.append(actions);
  if (f.fix && !applied.has(f.id) && !dismissed.has(f.id)) body.append(el("p", "hint", T.backupHint));

  item.append(row);
  if (open.has(f.id)) item.append(body);
  return item;
}

function renderFindings() {
  const findings = report?.findings ?? [];
  const order = [...findings].sort((a, b) => {
    const sa = severity(a) ? 0 : 1;
    const sb = severity(b) ? 0 : 1;
    if (sa !== sb) return sa - sb;
    const da = dismissed.has(a.id) ? 1 : 0;
    const db = dismissed.has(b.id) ? 1 : 0;
    return da - db;
  });
  $("none").hidden = order.length > 0;
  $("cards").replaceChildren(...order.map(findingRow));
  const { problems, suggestions } = stats();
  $("writing-count").textContent = `${T.problems(problems.filter((f) => !applied.has(f.id) && !dismissed.has(f.id)).length)} · ${T.suggestions(suggestions.filter((f) => !dismissed.has(f.id)).length)}`;
}

async function runFix(f, button) {
  if (busy) return;
  busy = true;
  button.disabled = true;
  const before = button.textContent;
  button.textContent = T.working;
  try {
    const res = await fetch(api("fix"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-tidy-token": token },
      body: JSON.stringify({ findingId: f.id }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(pick(data.message) || res.statusText);
    if (data.ok === false) toast(pick(data.message) || T.failed(""));
    else {
      applied.add(f.id);
      toast(T.fixed(data.changed?.length || 0));
    }
    if (data.report) {
      report = data.report;
      render();
    }
  } catch (error) {
    toast(T.failed(error.message));
  } finally {
    busy = false;
    button.disabled = false;
    button.textContent = before;
  }
}

async function act(payload, button) {
  if (busy) return;
  busy = true;
  button.disabled = true;
  try {
    const res = await fetch(api("action"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-tidy-token": token },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(pick(data.message) || res.statusText);
    if (payload.action === "open") toast(T.opened);
    if (data.report) {
      report = data.report;
      render();
    }
    if (data.changed) toast(T.fixed(data.changed.length));
  } catch (error) {
    toast(T.failed(error.message));
  } finally {
    busy = false;
    button.disabled = false;
  }
}

function cleanupRow(item) {
  const row = el("label", "pick-row");
  const box = el("input");
  box.type = "checkbox";
  box.checked = picked.has(item.id);
  box.addEventListener("change", () => {
    if (box.checked) picked.add(item.id);
    else picked.delete(item.id);
    pickBar();
  });
  const main = el("div", "pick-main");
  const title = el("div", "pick-title");
  title.append(el("span", "label", pick(item.label)), el("span", "chip", T.kinds[item.kind] || item.kind));
  const ctx = [item.where, item.when].filter(Boolean).join(" · ");
  if (ctx) main.append(title, el("p", "pick-where", ctx), el("p", "pick-why", pick(item.why)));
  else main.append(title, el("p", "pick-why", pick(item.why)));
  const meta = el("div", "pick-meta");
  meta.append(el("span", null, mb(item.size)));
  if (item.ageDays != null) meta.append(el("span", null, en ? `${item.ageDays} days` : `${item.ageDays} 天`));
  row.append(box, main, meta);
  row.title = item.path || "";
  return row;
}

function pickBar() {
  const rows = (report?.inventory?.cleanup?.items || []).filter((i) => picked.has(i.id));
  const bar = $("pick-bar");
  bar.hidden = rows.length === 0;
  $("pick-text").textContent = T.picked(rows.length, mb(rows.reduce((n, i) => n + i.size, 0)));
}

function renderCleanup() {
  const items = report?.inventory?.cleanup?.items ?? [];
  const host = $("cleanup-list");
  host.replaceChildren();
  $("cleanup-none").hidden = items.length > 0;
  $("cleanup-meta").textContent = `${T.cleanupMeta(items.length)} · ${mb(items.reduce((n, i) => n + i.size, 0))}`;
  $("badge-cleanup").hidden = !items.length;
  $("badge-cleanup").textContent = String(items.length);
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.tool)) groups.set(item.tool, []);
    groups.get(item.tool).push(item);
  }
  for (const [tool, list] of groups) {
    const block = el("section", "tool-group");
    const head = el("div", "group-head");
    const bytes = list.reduce((n, i) => n + i.size, 0);
    const info = (report?.inventory?.tools || []).find((t) => t.id === tool);
    const title = info ? pick(info.label) : tool;
    head.append(el("h2", null, title), el("span", "count", `${list.length} · ${mb(bytes)}`));
    const all = el("button", "btn", list.every((i) => picked.has(i.id)) ? T.none : T.all);
    all.type = "button";
    all.addEventListener("click", () => {
      const on = !list.every((i) => picked.has(i.id));
      for (const i of list) {
        if (on) picked.add(i.id);
        else picked.delete(i.id);
      }
      renderCleanup();
    });
    head.append(all);
    const box = el("div", "picks");
    const sorted = list.slice().sort((a, b) => b.size - a.size);
    const groupFolded = sorted.length > GROUP_LIMIT && !expandedGroups.has(tool);
    for (const item of groupFolded ? sorted.slice(0, GROUP_LIMIT) : sorted) box.append(cleanupRow(item));
    if (sorted.length > GROUP_LIMIT) {
      const more = el("button", "btn more-btn", groupFolded ? T.moreRows(sorted.length - GROUP_LIMIT) : T.less);
      more.type = "button";
      more.addEventListener("click", () => {
        if (groupFolded) expandedGroups.add(tool);
        else expandedGroups.delete(tool);
        renderCleanup();
      });
      const wrap = el("div", "more-wrap");
      wrap.append(more);
      box.append(wrap);
    }
    block.append(head, el("p", "block-desc", T.cleanupGroup(title)), box);
    host.append(block);
  }
  pickBar();
}

function rows(target, entries) {
  const folded = entries.length > ROW_LIMIT && !expandedLists.has(target.id);
  const shown = folded ? entries.slice(0, ROW_LIMIT) : entries;
  const nodes = shown.map((entry) => {
      const li = el("li", "row");
      const head = el("button", "row-head");
      head.type = "button";
      head.setAttribute("aria-expanded", "false");
      const main = el("span", "row-main");
      main.append(el("span", "k", entry.title));
      if (entry.desc) main.append(el("span", "sub", entry.desc));
      const side = el("span", "row-side");
      if (entry.meta) side.append(el("span", "v", entry.meta));
      for (const tag of (entry.tags || []).filter(Boolean)) side.append(el("span", "tag", tag));
      side.append(el("span", "chev"));
      head.append(main, side);
      li.append(head);
      const details = (entry.details || []).filter(([, value]) => value != null && value !== "");
      const rowActions = entry.actions || [];
      if (details.length || rowActions.length) {
        const body = el("div", "row-body");
        body.hidden = true;
        for (const [key, value] of details) {
          const line = el("div", "kv");
          line.append(el("span", "k", key), el("span", "v", value));
          body.append(line);
        }
        if (rowActions.length) {
          const bar = el("div", "actions row-actions");
          for (const action of rowActions) {
            const btn = el("button", `btn${action.tone ? ` ${action.tone}` : ""}`, action.label);
            btn.type = "button";
            btn.addEventListener("click", (event) => {
              event.stopPropagation();
              action.onClick(btn);
            });
            bar.append(btn);
          }
          body.append(bar);
        }
        head.addEventListener("click", () => {
          const on = li.classList.toggle("open");
          head.setAttribute("aria-expanded", String(on));
          body.hidden = !on;
        });
        li.append(body);
      }
      return li;
  });
  if (entries.length > ROW_LIMIT) {
    const row = el("li", "more-row");
    const button = el("button", "rows-more", folded ? T.moreRows(entries.length - ROW_LIMIT) : T.less);
    button.type = "button";
    button.addEventListener("click", () => {
      if (folded) expandedLists.add(target.id);
      else expandedLists.delete(target.id);
      rows(target, entries);
    });
    row.append(button);
    nodes.push(row);
  }
  target.replaceChildren(...nodes);
}

function renderInventory() {
  const inv = report.inventory;
  const cfg = report.config || "";
  renderHero();
  const assetCount = Object.values(inv.assetDirs || {}).flat().reduce((n, d) => n + (d.files?.length || 0), 0);
  const inventoryCount =
    inv.plugins.total + inv.providers.length + inv.mcp.length + inv.skills.library +
    assetCount + ((inv.instructions?.rows || []).length || inv.instructions?.sets || 0) +
    (inv.claudePlugins?.entries?.length || 0) + (inv.pi?.rows?.length || 0);
  $("inv-meta").textContent = T.inventoryMeta(inventoryCount);

  const pluginRows = inv.plugins.rows
    .slice()
    .sort((a, b) => Number(b.size) - Number(a.size))
    .map((r) => {
      const meta = r.magpie || {};
      const title = typeof meta.name === "string" && meta.name ? meta.name : r.name;
      const summary = pick(meta.summary) || r.description || "";
      const state = !r.installed ? T.notInstalled : r.off ? T.off : "";
      const version = r.version
        ? `${r.version}${r.want && r.want !== r.version && /^[\d^~]/.test(r.want) ? ` · ${T.wanted} ${r.want}` : ""}`
        : "—";
      return {
        title,
        desc: summary || (en ? `Plugin package ${r.name}` : `插件包 ${r.name}`),
        meta: version,
        tags: [state, r.size ? mb(r.size) : ""],
        details: [
          [T.dName, title],
          [T.dPackage, r.name],
          [T.dSpec, r.spec],
          [T.dWhere, r.path || ""],
          [T.dWhat, summary || (en ? "No description in its package.json." : "它的 package.json 里没写介绍。")],
        ],
        actions: [
          ...(r.installed && r.path ? [{ label: T.openWhere, onClick: (btn) => act({ action: "open", scope: "plugin", key: r.spec }, btn) }] : []),
          ...(r.self ? [] : [{
            label: r.installed ? T.uninstall : T.removeEntry,
            tone: "danger",
            onClick: (btn) => {
              if (!confirm(r.installed ? T.askUninstall(title) : T.askRemoveEntry(title))) return;
              act({ action: "uninstall", spec: r.spec }, btn);
            },
          }]),
        ],
      };
    });
  $("count-plugins").textContent = `${inv.plugins.total}`;
  rows($("rows-plugins"), pluginRows);

  const providerRows = inv.providers
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => {
      const title = p.name && p.name !== p.id ? p.name : p.id;
      const desc = p.chat
        ? en
          ? `Model source at ${p.chat}`
          : `模型来源，地址 ${p.chat}`
        : en
          ? "Model source configured in magpie"
          : "写进 magpie 的模型来源配置";
      return {
        title,
        desc,
        meta: `${T.keys(p.keys)}${p.off ? ` · ${T.off}` : ""}`,
        tags: [p.plugin ? T.fromPlugin : "", p.models ? `${p.models} ${T.models}` : ""],
        details: [
          [T.dId, p.id],
          [T.dName, p.name || ""],
          [T.dChat, p.chat || ""],
          [T.dKeys, `${p.keys}`],
          [T.dModels, p.models ? `${p.models}` : ""],
          [T.dFallback, (p.fallback || []).join(", ")],
          [T.dFrom, p.plugin ? T.fromPlugin : ""],
          [T.dWhere, cfg ? `${cfg}/providers.json` : ""],
        ],
        actions: [{ label: T.openWhere, onClick: (btn) => act({ action: "open", scope: "provider", key: p.id }, btn) }],
      };
    });
  $("count-providers").textContent = `${inv.providers.length}`;
  rows($("rows-providers"), providerRows);

  const mcpRows = inv.mcp.map((m) => {
    const desc = m.plugin
      ? en
        ? `Supplied by plugin ${m.plugin}`
        : `由插件 ${m.plugin} 带来`
      : m.agents.length
        ? en
          ? `Available to ${m.agents.join(", ")}`
          : `开放给 ${m.agents.join("、")} 使用`
        : en
          ? "Standalone MCP server"
          : "单独登记的 MCP 服务器";
    return {
      title: m.name,
      desc,
      meta: m.transport,
      tags: [m.local ? T.localOnly : "", m.plugin ? T.fromPlugin : ""],
      details: [
        [T.dId, m.name],
        [T.dTransport, m.transport],
        [T.dUrl, m.url],
        [T.dCommand, m.command],
        [T.dAgents, m.agents.join(", ")],
        [T.dFrom, m.plugin || ""],
        [T.dLocal, m.local ? T.yes : ""],
        [T.dWhere, cfg ? `${cfg}/library.json` : ""],
      ],
      actions: [{ label: T.openWhere, onClick: (btn) => act({ action: "open", scope: "mcp", key: m.name }, btn) }],
    };
  });
  $("count-mcp").textContent = `${inv.mcp.length}`;
  rows($("rows-mcp"), mcpRows);

  const skillRows = [
    {
      title: en ? "magpie library" : "magpie 技能库",
      desc: en
        ? "Skills magpie keeps itself and links into each agent's skill folder."
        : "magpie 自己保存的一份技能，会链接到各个 agent 的技能目录。",
      meta: `${inv.skills.library} ${en ? "skills" : "个技能"}`,
      details: [
        [
          T.dWhat,
          en
            ? "A skill is a folder with a SKILL.md of instructions an agent can load. magpie keeps the source copy here."
            : "技能是一份带 SKILL.md 的操作说明，agent 需要时可以加载。magpie 在这里保存原件。",
        ],
        [T.dSeen, `${inv.skills.seen}`],
        [T.dWhere, cfg ? `${cfg}/library.json` : ""],
      ],
      actions: inv.skills.libraryExists ? [{ label: T.openWhere, onClick: (btn) => act({ action: "open", scope: "skill", key: "library" }, btn) }] : [],
    },
    ...inv.skills.dirs.map((d) => ({
      title: d.agent,
      desc: en ? `Skill folder that ${d.agent} reads.` : `${d.agent} 读取的技能目录。`,
      meta: `${d.count} ${en ? "skills" : "个技能"}`,
      details: [
        [T.dId, d.agent],
        [T.dWhere, d.dir],
        [T.dHowMany, `${d.count}`],
      ],
      actions: [{ label: T.openWhere, onClick: (btn) => act({ action: "open", scope: "skill", key: d.agent }, btn) }],
    })),
  ];
  rows($("rows-skills"), skillRows);
  $("count-skills").textContent = `${inv.skills.library}`;

  const backups = inv.disk.backups || [];
  rows($("rows-disk"), [
    {
      title: T.gatewayLogs,
      desc: en
        ? "Request and reply bodies the local gateway has logged; they pile up here over time."
        : "本机网关记下的请求和回复正文，用久了会在这里越堆越大。",
      meta: `${inv.disk.conversationsMB} MB`,
      tags: [`${inv.disk.conversationFiles} ${en ? "files" : "个文件"}`],
      details: [
        [
          T.dWhat,
          en
            ? "The gateway keeps conversations on this machine; the gateway-log findings and cleanup move these files to the trash."
            : "网关把对话记录留在这台机器上；体检和清理里处理的网关日志就是这些文件。",
        ],
        [T.dWhere, cfg ? `${cfg}/gateway-conversations` : ""],
        [T.dSize, `${inv.disk.conversationsMB} MB`],
        [T.dHowMany, `${inv.disk.conversationFiles}`],
      ],
      actions: inv.disk.logsExists ? [{ label: T.openWhere, onClick: (btn) => act({ action: "open", scope: "disk", key: "logs" }, btn) }] : [],
    },
    {
      title: T.backups,
      desc: en ? "Old copies of magpie config files (*.bak) kept before changes." : "改配置前留下的旧副本（*.bak 文件）。",
      meta: `${backups.length} ${en ? "files" : "份"}`,
      details: [
        [
          T.dWhat,
          en
            ? "They can contain old provider keys and settings; cleanup keeps only the newest three."
            : "它们可能带着旧的供应商密钥和设置；清理时只会保留最新三份。",
        ],
        [T.dWhere, cfg],
        [T.dFiles, backups.join("\n")],
      ],
      actions: [{ label: T.openWhere, onClick: (btn) => act({ action: "open", scope: "disk", key: "backups" }, btn) }],
    },
  ]);

  const emptyRow = { title: T.noneFound, desc: T.noneFoundDesc };
  const openRow = (scope, key) => [ { label: T.openWhere, onClick: (btn) => act({ action: "open", scope, key }, btn) } ];
  const claudeInv = inv.claudePlugins || { root: "", exists: false, entries: [] };
  const claudeRows = [
    ...(claudeInv.exists && claudeInv.root ? [{
      title: en ? "Claude Code plugin folder" : "Claude Code 插件目录",
      desc: claudeInv.entries.length ? (en ? "Where Claude Code keeps its plugins." : "Claude Code 保存插件的地方。") : T.noneFoundDesc,
      meta: `${claudeInv.entries.length} ${en ? "items" : "项"}`,
      details: [[T.dWhere, claudeInv.root]],
      actions: openRow("claude-plugin", "__root"),
    }] : []),
    ...claudeInv.entries.map((e) => ({
      title: e.name,
      desc: e.dir ? (en ? "Plugin directory" : "插件目录") : (en ? "Plugin file" : "插件文件"),
      meta: e.dir ? (en ? "dir" : "目录") : (en ? "file" : "文件"),
      details: [
        [T.dWhere, e.path],
        [T.dStatus, e.link ? (en ? "symlink" : "符号链接") : e.dir ? (en ? "directory" : "目录") : (en ? "file" : "文件")],
      ],
      actions: openRow("claude-plugin", e.path),
    })),
  ];
  rows($("rows-claude"), claudeRows.length ? claudeRows : [emptyRow]);
  $("count-claude").textContent = `${claudeInv.entries.length}`;

  const piInv = inv.pi || { declared: 0, installed: 0, root: "", exists: false, rows: [] };
  const piInventoryRows = [
    ...(piInv.exists && piInv.root ? [{
      title: en ? "pi plugin folder" : "pi 插件目录",
      desc: T.invDescPi,
      meta: `${piInv.declared} ${en ? "declared" : "个声明"} · ${piInv.installed} ${en ? "installed" : "个已装"}`,
      details: [
        [T.dWhere, piInv.root],
        [T.dWhat, T.invDescPi],
      ],
      actions: openRow("pi", "__root"),
    }] : []),
    ...(piInv.rows || []).map((r) => ({
      title: r.name,
      desc: r.extra
        ? (en ? "Installed but not declared in package.json" : "已经装在 node_modules 里，但 package.json 没声明")
        : r.installed
          ? (en ? "Declared and installed" : "已声明，也已经装上")
          : (en ? "Declared but missing from node_modules" : "package.json 里声明了，但 node_modules 里没有"),
      meta: r.version || r.want || "",
      tags: [r.installed ? "" : T.notInstalled, r.extra ? T.dExtra : ""],
      details: [
        [T.dName, r.name],
        [T.dWant, r.want || ""],
        [T.dVersion, r.version || ""],
        [T.dWhere, r.path],
      ],
      actions: r.installed ? openRow("pi", r.path) : [],
    })),
  ];
  rows($("rows-pi"), piInventoryRows.length ? piInventoryRows : [emptyRow]);
  $("count-pi").textContent = `${(piInv.rows || []).length}`;

  const assetDirs = inv.assetDirs || {};
  const assetBlock = (kind, target, countTarget) => {
    const dirs = assetDirs[kind] || [];
    const list = dirs.map((d) => ({
      title: d.dir,
      desc: d.files.length ? d.files.slice(0, 8).join(", ") + (d.files.length > 8 ? " …" : "") : T.noneFoundDesc,
      meta: `${d.files.length} ${en ? "items" : "项"}`,
      details: [
        [T.dWhere, d.dir],
        [T.dFiles, d.files.join("\n")],
      ],
      actions: openRow("asset", d.dir),
    }));
    rows(target, list.length ? list : [emptyRow]);
    $(countTarget).textContent = `${dirs.reduce((n, d) => n + d.files.length, 0)}`;
  };
  assetBlock("subagents", $("rows-subagents"), "count-subagents");
  assetBlock("commands", $("rows-commands"), "count-commands");
  assetBlock("rules", $("rows-rules"), "count-rules");

  const instr = inv.instructions || { sets: 0, files: 0, dir: "", dirExists: false, rows: [] };
  const instructionRows = [
    ...(instr.dir ? [{
      title: en ? "Instruction set folder" : "指令集目录",
      desc: T.invDescInstructions,
      meta: `${instr.sets} ${en ? "sets" : "个指令集"} · ${instr.files} ${en ? "files" : "个文件"}`,
      tags: instr.missingFiles?.length ? [`${instr.missingFiles.length} ${T.missing}`] : [],
      details: [
        [T.dWhere, instr.dir],
        [T.dHowMany, `${instr.files}`],
        [T.dWhat, T.invDescInstructions],
      ],
      actions: instr.dirExists ? openRow("instruction", "dir") : [],
    }] : []),
    ...(instr.rows || []).map((r) => ({
      title: r.id,
      desc: r.source === "file"
        ? (en ? "File without a matching library entry" : "文件有，但 library.json 里没有对应记录")
        : r.present === false
          ? (en ? "Library entry whose file is missing" : "library.json 里有记录，但文件不见了")
          : (en ? "Library instruction set" : "技能库里的指令集"),
      meta: r.source === "file" ? T.fileRow : T.libraryRow,
      details: [
        [T.dId, r.id],
        [T.dWhere, r.path],
        [T.dSource, r.source === "file" ? T.fileRow : T.libraryRow],
        [T.dStatus, r.present === false ? T.missing : T.yes],
      ],
      actions: r.present === false ? [] : openRow("instruction", r.path),
    })),
  ];
  rows($("rows-instructions"), instructionRows.length ? instructionRows : [emptyRow]);
  $("count-instructions").textContent = `${(instr.rows || []).length || instr.sets}`;
}

function render() {
  if (!report) return;
  renderHero();
  renderCategories();
  renderFindings();
  renderCleanup();
  renderInventory();
}

function show(tab) {
  for (const button of document.querySelectorAll("[data-tab]")) {
    const on = button.dataset.tab === tab;
    button.classList.toggle("on", on);
    button.setAttribute("aria-selected", String(on));
  }
  $("findings").hidden = tab !== "findings";
  $("cleanup").hidden = tab !== "cleanup";
  $("inventory").hidden = tab !== "inventory";
}

// The three big rows on the checkup page go somewhere: cleaning opens the
// cleanup tab, while problems and suggestions open the first matching
// finding and scroll to it, so all three visibly respond to a click.
function goCategory(kind) {
  if (kind === "cleanup") return show("cleanup");
  show("findings");
  const cards = () => [...$("cards").children].filter((c) => c.classList.contains("finding"));
  const target = cards().find((c) => c.dataset.kind === kind && !c.classList.contains("done") && !dismissed.has(c.dataset.id));
  if (!target) {
    toast(pick(kind === "problems"
      ? { zh: "没有需要处理的问题了。", en: "Nothing needs a look." }
      : { zh: "没有建议了。", en: "No suggestions." }));
    return;
  }
  const id = target.dataset.id;
  open.add(id);
  renderFindings();
  const fresh = [...$("cards").children].find((c) => c.dataset.id === id);
  fresh?.scrollIntoView({ block: "center", behavior: "smooth" });
  fresh?.classList.add("flash");
  setTimeout(() => fresh?.classList.remove("flash"), 1400);
}

async function load(force = false) {
  if (busy && !force) return;
  const owned = !busy;
  if (owned) busy = true;
  const button = $("rescan");
  button.classList.add("spin");
  try {
    const res = await fetch(api("report"), { headers: { "x-tidy-token": token } });
    if (!res.ok) throw new Error(res.statusText);
    report = await res.json();
    render();
  } catch (error) {
    toast(`${T.unreachable} ${error.message}`);
  } finally {
    button.classList.remove("spin");
    if (owned) busy = false;
  }
}

for (const button of document.querySelectorAll("[data-tab]")) {
  button.addEventListener("click", () => show(button.dataset.tab));
}

$("pick-go").addEventListener("click", async () => {
  const rowsToMove = (report?.inventory?.cleanup?.items || []).filter((i) => picked.has(i.id));
  if (!rowsToMove.length) return toast(T.nothingPicked);
  const size = mb(rowsToMove.reduce((n, i) => n + i.size, 0));
  if (!confirm(T.askMove(rowsToMove.length, size))) return;
  if (busy) return;
  busy = true;
  $("pick-go").disabled = true;
  try {
    const res = await fetch(api("fix"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-tidy-token": token },
      body: JSON.stringify({ kind: "trash-files", picks: rowsToMove.map((i) => i.id) }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(pick(data.message) || res.statusText);
    toast(T.fixed(data.changed?.length || 0));
    picked.clear();
    if (data.report) {
      report = data.report;
      render();
    } else await load(true);
  } catch (error) {
    toast(T.failed(error.message));
  } finally {
    busy = false;
    $("pick-go").disabled = false;
  }
});

$("rescan").addEventListener("click", () => load());
labels();
if (report) render();
else load();

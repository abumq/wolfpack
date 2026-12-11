// Counts what an unfold or preview run used, from Claude Code's transcripts:
// the tokens of each model, the sub-agents, and an estimated cost at API list
// prices. The plugin's Stop hook writes the result into generated.runs of each
// blueprint an unfold run built, or into runs of the change.json of a comparison
// that a preview run built. No dependencies beyond Node 18.
//
// A run starts at the last /blueprint:unfold, /blueprint:preview or
// /blueprint:research command, or the last Skill call to one of them, in the
// session's transcript. A research run builds with unfold's build.mjs and is
// recorded like an unfold run. Its sub-agents
// are the transcripts in <session>/subagents/ that started after it.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findRoot } from "./set.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const PRICES = JSON.parse(readFileSync(join(here, "..", "..", "assets", "prices.json"), "utf8"));

const COMMAND = /<command-name>\/blueprint:(unfold|preview|research)<\/command-name>/;
const SKILL = /^blueprint:(unfold|preview|research)$/;
const BUILD = /(?:^|[\s/"'])build\.mjs(?=["'\s]|$)/;

// Reads a transcript. With `mustInclude`, returns [] at once when the text
// doesn't contain it, so a session that never ran unfold costs one file read.
export function readTranscript(path, mustInclude) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return [];
  }
  if (mustInclude && !text.includes(mustInclude)) return [];
  const out = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      /* a partly written line */
    }
  }
  return out;
}

const contentOf = (e) => (e && e.message && e.message.content) || [];
const textOf = (e) => {
  const c = contentOf(e);
  return typeof c === "string" ? c : c.filter((b) => b && b.type === "text").map((b) => b.text || "").join("\n");
};
const toolUses = (e) => (e && e.type === "assistant" && Array.isArray(contentOf(e)) ? contentOf(e).filter((b) => b && b.type === "tool_use") : []);

// The entry that starts the last run: { index, skill } with skill "unfold",
// "preview" or "research", or { index: -1 }.
export function findRunStart(entries) {
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    const m = e.type === "user" && !e.isSidechain && COMMAND.exec(textOf(e));
    if (m) return { index: i, skill: m[1] };
    for (const b of toolUses(e)) {
      const s = b.name === "Skill" && b.input && SKILL.exec(String(b.input.skill || ""));
      if (s) return { index: i, skill: s[1] };
    }
  }
  return { index: -1 };
}

// The index of the user's last prompt: where the current turn starts.
export function lastPrompt(entries) {
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.type !== "user" || e.isSidechain || e.isMeta) continue;
    const c = contentOf(e);
    if (typeof c === "string" || (Array.isArray(c) && c.some((b) => b && b.type === "text"))) return i;
  }
  return 0;
}

// Splits a shell command into words, enough to read "cd <dir> && node <path>/build.mjs <blueprint>".
function words(cmd) {
  const out = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(&&|\|\||;)|([^\s"';&|]+)/g;
  let m;
  while ((m = re.exec(cmd))) out.push(m[3] ? { op: m[3] } : { w: m[1] ?? m[2] ?? m[4] });
  return out;
}

const expand = (p, home) => (p === "~" ? home : p.startsWith("~/") ? join(home, p.slice(2)) : p);

// What a skill's build.mjs ran on after the start index: blueprint files for
// unfold, comparison folders for preview.
export function builtBlueprints(entries, from, skill = "unfold", home = process.env.HOME || "") {
  return builtPages(entries, from, skill, home).map((p) => p.blueprint);
}

// The same, with the page each build wrote when its command named one:
// [{ blueprint, out }], out null for the default index.html beside the blueprint.
// The last build of a blueprint wins.
export function builtPages(entries, from, skill = "unfold", home = process.env.HOME || "") {
  const built = new Map();
  const script = new RegExp(`${skill}\\/scripts\\/build\\.mjs`);
  for (const e of entries.slice(from)) {
    for (const b of toolUses(e)) {
      if (b.name !== "Bash" || !b.input || typeof b.input.command !== "string") continue;
      const cmd = b.input.command;
      if (!script.test(cmd)) continue;
      let cwd = e.cwd || process.cwd();
      const ws = words(cmd);
      for (let i = 0; i < ws.length; i++) {
        if (ws[i].w === "cd" && ws[i + 1] && ws[i + 1].w) cwd = resolve(cwd, expand(ws[i + 1].w, home));
        if (!ws[i].w || !BUILD.test(ws[i].w) || !script.test(ws[i].w)) continue;
        const rest = ws.slice(i + 1);
        const end = rest.findIndex((x) => x.op);
        const positional = (end < 0 ? rest : rest.slice(0, end)).filter((x, j, a) => x.w && !x.w.startsWith("--") && !(a[j - 1] && a[j - 1].w === "--out"));
        if (!positional.length) continue;
        const abs = (w) => { const p = expand(w, home); return isAbsolute(p) ? p : resolve(cwd, p); };
        const blueprint = abs(positional[0].w);
        built.delete(blueprint);
        built.set(blueprint, { blueprint, out: positional[1] ? abs(positional[1].w) : null });
      }
    }
  }
  return [...built.values()];
}

const empty = () => ({ requests: 0, input: 0, output: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheRead: 0 });

// Adds the usage of the assistant messages from index `from` to `into`, by model.
// A message can span several transcript lines that repeat its usage, so each
// message id counts once.
export function addUsage(entries, from, into = {}, seen = new Set()) {
  for (const e of entries.slice(from)) {
    if (e.type !== "assistant" || !e.message || !e.message.usage) continue;
    const id = e.message.id || e.requestId || e.uuid;
    if (seen.has(id)) continue;
    seen.add(id);
    const model = String(e.message.model || "");
    if (!model || model.startsWith("<")) continue;
    const u = e.message.usage;
    const key = model + (u.speed === "fast" ? " (fast)" : "");
    const m = (into[key] ||= empty());
    const write = u.cache_creation || {};
    const w1h = write.ephemeral_1h_input_tokens || 0;
    const wAll = u.cache_creation_input_tokens || 0;
    m.requests++;
    m.input += u.input_tokens || 0;
    m.output += u.output_tokens || 0;
    m.cacheWrite1h += w1h;
    m.cacheWrite5m += Math.max(0, wAll - w1h);
    m.cacheRead += u.cache_read_input_tokens || 0;
  }
  return into;
}

// The price of one model id: the longest id in the table that it starts with,
// so "claude-opus-5-5[1m]" or a dated id still matches.
export function priceOf(model, prices = PRICES) {
  const base = model.replace(/ \(fast\)$/, "").replace(/\[.*\]$/, "");
  const id = Object.keys(prices.models).filter((k) => base === k || base.startsWith(k + "-")).sort((a, b) => b.length - a.length)[0];
  return id ? prices.models[id] : null;
}

// The estimated cost in dollars, and the models without a price.
export function costOf(models, prices = PRICES) {
  let usd = 0;
  const unpriced = [];
  for (const [model, m] of Object.entries(models)) {
    const p = priceOf(model, prices);
    if (!p) { unpriced.push(model); continue; }
    const k = model.endsWith(" (fast)") ? prices.fast : 1;
    usd += k * (m.input * p.input + m.output * p.output + m.cacheWrite5m * p.input * prices.cacheWrite5m
      + m.cacheWrite1h * p.input * prices.cacheWrite1h + m.cacheRead * p.cacheRead) / 1e6;
  }
  return { usd: Math.round(usd * 100) / 100, unpriced };
}

// The sub-agent transcripts of a session that started at or after `since` (ms).
export function subagentTranscripts(transcriptPath, sessionId, since) {
  const dir = join(dirname(transcriptPath), sessionId || basename(transcriptPath, ".jsonl"), "subagents");
  if (!existsSync(dir)) return [];
  const out = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".jsonl")) continue;
    const entries = readTranscript(join(dir, f));
    const first = entries.find((e) => e.timestamp);
    if (!first || Date.parse(first.timestamp) < since) continue;
    out.push({ file: join(dir, f), entries });
  }
  return out;
}

// The module a sub-agent worked on: the id of the modules/<id>/blueprint.json it wrote.
export function moduleOfAgent(entries) {
  for (const e of entries) {
    for (const b of toolUses(e)) {
      const p = b.input && (b.input.file_path || b.input.path);
      if (typeof p !== "string" || !["Write", "Edit", "MultiEdit"].includes(b.name)) continue;
      const m = /[\\/]modules[\\/]([a-z0-9][a-z0-9-]*)[\\/]blueprint\.json$/.exec(p);
      if (m) return { id: m[1], file: p };
    }
  }
  return null;
}

function runEntry(id, started, ended, models, agents, prices) {
  const cost = costOf(models, prices);
  const run = { id, started, ended, models, subagents: agents, costUsd: cost.usd, prices: prices.id };
  if (cost.unpriced.length) run.unpriced = cost.unpriced;
  return run;
}

// Counts the last unfold run of a session, from its start to now. Returns
// null unless the current turn (since the user's last prompt) built a blueprint,
// so that later turns about something else don't touch the record.
export function countRun(transcriptPath, { sessionId, prices = PRICES } = {}) {
  const entries = readTranscript(transcriptPath, "blueprint:");
  const { index: start, skill } = findRunStart(entries);
  if (start < 0) return null;
  const pages = builtPages(entries, Math.max(start, lastPrompt(entries)), skill === "research" ? "unfold" : skill);
  if (!pages.length) return null;
  const targets = pages.map((p) => p.blueprint);
  const first = entries[start];
  const since = Date.parse(first.timestamp || 0) || 0;
  const last = [...entries].reverse().find((e) => e.timestamp);
  const id = first.uuid || String(since);
  const entry = (models, agents) => runEntry(id, first.timestamp || null, (last && last.timestamp) || null, models, agents, prices);

  const total = addUsage(entries, start);
  const shares = {};
  const agents = subagentTranscripts(transcriptPath, sessionId || first.sessionId, since);
  for (const a of agents) {
    addUsage(a.entries, 0, total);
    const mod = moduleOfAgent(a.entries);
    if (!mod) continue;
    const s = (shares[mod.id] ||= { models: {}, agents: 0 });
    addUsage(a.entries, 0, s.models);
    s.agents++;
  }
  const modules = Object.fromEntries(Object.entries(shares).map(([mid, s]) => [mid, entry(s.models, s.agents)]));
  return { skill, targets, pages, total: entry(total, agents.length), modules };
}

// Puts a run into generated.runs of a blueprint file, or into runs at the top of a
// change.json (top: true). The entry with the same id is replaced, so a run
// that builds several times keeps one entry.
export function recordRun(file, run, { top = false } = {}) {
  let doc;
  try {
    doc = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return false;
  }
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return false;
  const holder = top ? doc : doc.generated && typeof doc.generated === "object" ? doc.generated : (doc.generated = {});
  const runs = Array.isArray(holder.runs) ? holder.runs.filter((r) => r && r.id !== run.id) : [];
  runs.push(run);
  holder.runs = runs;
  writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
  return true;
}

// Records a counted run: the whole run on each blueprint it built (for a guide
// split into modules, on its overview blueprint), and each module's share on that
// module's blueprint. Returns the files written.
export function recordCounted(counted) {
  if (counted.skill === "preview") {
    // A comparison folder: the run goes in its change.json, made if missing.
    const written = [];
    for (const d of counted.targets) {
      if (!existsSync(join(d, "current.json"))) continue;
      const file = join(d, "change.json");
      if (!existsSync(file)) writeFileSync(file, "{}\n");
      if (recordRun(file, counted.total, { top: true })) written.push(file);
    }
    return written;
  }
  const roots = new Set();
  for (const t of counted.targets) {
    if (!existsSync(t)) continue;
    let root = null;
    try {
      root = findRoot(t);
    } catch {
      /* not part of a set */
    }
    roots.add(root || t);
  }
  const written = [];
  for (const r of roots) {
    let ids = [];
    try {
      const m = JSON.parse(readFileSync(r, "utf8"));
      ids = Array.isArray(m.modules) ? m.modules.map((x) => x && x.id).filter(Boolean) : [];
    } catch {
      continue;
    }
    const shares = Object.entries(counted.modules).filter(([id]) => ids.includes(id));
    const run = { ...counted.total };
    if (shares.length) run.modules = Object.fromEntries(shares.map(([id, m]) => [id, m.costUsd]));
    if (recordRun(r, run)) written.push(r);
    for (const [id, m] of shares) {
      const file = join(dirname(r), "modules", id, "blueprint.json");
      if (existsSync(file) && recordRun(file, { ...m, share: "module" })) written.push(file);
    }
  }
  return written;
}

// Builds again the pages of an unfold or research run once its usage is
// recorded, so that the Sources tab names the models of the run that made the
// page. Each page is built as it was: the same blueprint and the same page path,
// with warnings allowed as the skills allow them, and only when that page exists. A guide split into modules builds once.
// Returns the blueprints built.
export function rebuildPages(counted, { build = join(here, "..", "build.mjs") } = {}) {
  if (!counted || counted.skill === "preview" || !Array.isArray(counted.pages)) return [];
  const done = new Set(), built = [];
  for (const { blueprint, out } of counted.pages) {
    let root = null;
    try {
      root = findRoot(blueprint);
    } catch {
      /* not part of a set */
    }
    const key = root || blueprint;
    if (done.has(key)) continue;
    done.add(key);
    const page = out || join(dirname(root || blueprint), "index.html");
    if (!existsSync(blueprint) || !existsSync(page)) continue;
    const r = spawnSync(process.execPath, [build, blueprint, ...(out ? [out] : []), "--no-strict"], { stdio: "ignore", timeout: 20000 });
    if (r.status === 0) built.push(blueprint);
  }
  return built;
}

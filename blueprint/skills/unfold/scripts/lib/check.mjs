// Checks a blueprint: structure, references, layout and possible secrets.
// Returns { errors, warnings, hints, layout }. No dependencies beyond Node 18.
//
// errors stop the build. warnings make the page wrong or hard to read, and
// they fail a build unless --no-strict. hints point at explanation gaps (an edge no flow
// uses, no decisions or failure modes); they never fail a build.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, isAbsolute, join, normalize, resolve, sep } from "node:path";
import vm from "node:vm";
import { ACCENTS, accentError } from "./accent.mjs";

const here = dirname(fileURLToPath(import.meta.url));
export const ASSETS = join(here, "..", "..", "assets");

let layoutEngine = null;
export function loadLayout() {
  if (layoutEngine) return layoutEngine;
  const src = readFileSync(join(ASSETS, "layout.js"), "utf8");
  const sandbox = { globalThis: {} };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(src, sandbox, { filename: "layout.js" });
  layoutEngine = sandbox.BlueprintLayout;
  return layoutEngine;
}

const KINDS = new Set(["actor", "ui", "service", "api", "worker", "job", "function", "queue", "store", "cache", "bucket", "search", "external", "device"]);
const COLORS = new Set(["red", "orange", "amber", "green", "teal", "blue", "purple", "pink", "gray"]);
const TONES = new Set(["info", "warn", "ok", "unverified", "muted"]);
const ID = /^[A-Za-z0-9_-]+$/;
const STEP_TEXT_MAX = 420;
const ANIM_WARN_BYTES = 500 * 1024;
const ANIM_MAX_BYTES = 2 * 1024 * 1024;

// Patterns that suggest a secret or credential leaked into the blueprint.
const SECRET_PATTERNS = [
  [/AKIA[0-9A-Z]{16}/, "an AWS access key id"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, "a GitHub token"],
  [/\bxox[abposr]-[A-Za-z0-9-]{10,}/, "a Slack token"],
  [/\bsk-[A-Za-z0-9_-]{20,}/, "an API secret key"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, "a JWT"],
  [/(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*["']?[^\s"'`]{8,}/i, "a credential assignment"],
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]+@/i, "a URL with a password"],
];

function walkStrings(value, path, out) {
  if (typeof value === "string") out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, `${path}[${i}]`, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walkStrings(v, path ? `${path}.${k}` : k, out);
  return out;
}

const arr = (v) => (Array.isArray(v) ? v : []);

export const MODULES_MIN = 2;
export const MODULES_MAX = 16;
// A blueprint with more nodes than this, and no modules, gets a hint to split.
const SPLIT_HINT_NODES = 18;

// Checks the modules list of an overview blueprint. Returns the module ids.
function checkModules(blueprint, err) {
  const ids = new Set();
  if (blueprint.modules === undefined) return ids;
  if (!Array.isArray(blueprint.modules)) { err("modules must be an array"); return ids; }
  if (blueprint.modules.length < MODULES_MIN) err(`modules has ${blueprint.modules.length} item(s); a guide split into modules needs at least ${MODULES_MIN}`);
  if (blueprint.modules.length > MODULES_MAX) err(`modules has ${blueprint.modules.length} items, more than ${MODULES_MAX}: merge small modules, or narrow the subject`);
  blueprint.modules.forEach((m, i) => {
    const at = `modules[${i}]`;
    if (!m || typeof m !== "object") return err(`${at} must be an object`);
    if (!m.id || !MODULE_ID.test(m.id)) return err(`${at}.id "${m && m.id}" must be kebab case (it is the folder name under modules/)`);
    if (ids.has(m.id)) err(`duplicate module id "${m.id}"`);
    ids.add(m.id);
    if (!m.title || typeof m.title !== "string") err(`module "${m.id}" needs a title`);
    if (m.paths !== undefined && (!Array.isArray(m.paths) || m.paths.some((p) => typeof p !== "string"))) err(`module "${m.id}": paths must be a list of repo-relative paths`);
  });
  return ids;
}
export const MODULE_ID = /^[a-z0-9][a-z0-9-]*$/;
const EVIDENCE = new Set(["code", "public-sources"]);

// ctx.modules: the module ids of the set this blueprint belongs to, so that
// "module" fields and "module:<id>" targets can be checked. Without it, the
// blueprint's own modules list is used (an overview blueprint checked on its own).
export function checkBlueprint(blueprint, ctx = {}) {
  const errors = [];
  const warnings = [];
  const hints = [];
  const err = (m) => errors.push(m);
  const warn = (m) => warnings.push(m);
  const hint = (m) => hints.push(m);

  if (!blueprint || typeof blueprint !== "object" || Array.isArray(blueprint)) {
    return { errors: ["the blueprint must be a JSON object"], warnings, hints, layout: null };
  }
  if (blueprint.schema !== undefined && blueprint.schema !== 1) warn(`schema is ${blueprint.schema}; this renderer knows schema 1`);
  if (!blueprint.title || typeof blueprint.title !== "string") err("title is required");
  if (blueprint.accent !== undefined && !ACCENTS[blueprint.accent]) err(accentError(blueprint.accent, "accent"));
  if (!Array.isArray(blueprint.nodes) || blueprint.nodes.length === 0) err("nodes must be a non-empty array");

  // evidence: what the facts were checked against. "public-sources" is a blueprint
  // that blueprint:research built from documents, with no code behind it: its
  // citations are source links, not files.
  const gen = blueprint.generated && typeof blueprint.generated === "object" ? blueprint.generated : {};
  if (gen.evidence !== undefined && !EVIDENCE.has(gen.evidence)) err(`generated.evidence "${gen.evidence}" must be one of ${[...EVIDENCE].join(", ")}`);
  const fromSources = gen.evidence === "public-sources";
  const isUrl = (u) => typeof u === "string" && /^https?:\/\//.test(u);
  if (fromSources) for (const k of ["commit", "branch"]) if (gen[k] !== undefined) err(`generated.${k} must be left out when generated.evidence is public-sources: the blueprint comes from published sources, not from a repository`);
  if (fromSources && !arr(gen.sources).some((s) => s && isUrl(s.url))) warn("generated.evidence is public-sources but generated.sources has no url; list every source the blueprint cites, with its url");

  const ownModules = checkModules(blueprint, err);
  const moduleIds = ctx.modules ? new Set(ctx.modules) : ownModules;
  const moduleOk = (id) => moduleIds.has(id) && id !== ctx.current;

  const nodes = arr(blueprint.nodes);
  const edges = arr(blueprint.edges);
  const flows = arr(blueprint.flows);
  const states = arr(blueprint.states);

  const nodeIds = new Map();
  const tableIds = new Set();
  nodes.forEach((n, i) => {
    const at = `nodes[${i}]`;
    if (!n || typeof n !== "object") return err(`${at} must be an object`);
    if (!n.id || !ID.test(n.id)) return err(`${at}.id "${n.id}" must match ${ID} (no dots: a dot separates node and table)`);
    if (nodeIds.has(n.id)) err(`duplicate node id "${n.id}"`);
    nodeIds.set(n.id, n);
    if (!n.title) warn(`node "${n.id}" has no title`);
    if (n.kind && !KINDS.has(n.kind)) warn(`node "${n.id}": unknown kind "${n.kind}"; known: ${[...KINDS].join(", ")}`);
    for (const k of ["col", "row"]) if (!Number.isInteger(n[k]) || n[k] < 0) err(`node "${n.id}": ${k} must be an integer >= 0`);
    for (const k of ["colSpan", "rowSpan"]) if (n[k] !== undefined && (!Number.isInteger(n[k]) || n[k] < 1)) err(`node "${n.id}": ${k} must be an integer >= 1`);
    if (n.module !== undefined) {
      if (typeof n.module !== "string" || !moduleOk(n.module)) err(`node "${n.id}": module "${n.module}" is not ${moduleIds.size ? "another module of this guide" : "a module: only a guide split into modules links nodes to modules"}`);
    }
    if (!n.detail || !n.detail.summary) warn(`node "${n.id}" has no detail.summary; clicking it shows little`);
    const cites = fromSources ? arr(n.detail && n.detail.links).some((l) => l && isUrl(l.url)) : arr(n.detail && n.detail.files).length > 0;
    if (n.detail && !cites && !n.inferred && !n.module && n.kind !== "actor" && (fromSources || (!n.external && n.kind !== "external"))) {
      warn(fromSources ? `node "${n.id}" links no source and is not marked inferred` : `node "${n.id}" cites no files and is not marked inferred`);
    }
    const seen = new Set();
    arr(n.tables).forEach((t, j) => {
      if (!t || !t.id || !ID.test(t.id)) return err(`node "${n.id}" tables[${j}].id must match ${ID}`);
      if (seen.has(t.id)) err(`node "${n.id}": duplicate table id "${t.id}"`);
      seen.add(t.id);
      tableIds.add(`${n.id}.${t.id}`);
    });
  });

  // Overlapping grid cells.
  const cells = new Map();
  nodes.forEach((n) => {
    if (!n || !n.id || !Number.isInteger(n.col) || !Number.isInteger(n.row)) return;
    for (let c = n.col; c < n.col + (n.colSpan || 1); c++) {
      for (let r = n.row; r < n.row + (n.rowSpan || 1); r++) {
        const k = `${c},${r}`;
        if (cells.has(k)) err(`nodes "${cells.get(k)}" and "${n.id}" overlap at col ${c}, row ${r}`);
        else cells.set(k, n.id);
      }
    }
  });

  const zones = arr(blueprint.zones);
  const zoneBox = (z) => ({ c1: z.col, r1: z.row, c2: z.col + (z.colSpan || 1), r2: z.row + (z.rowSpan || 1) });
  zones.forEach((z, i) => {
    if (!Number.isInteger(z.col) || !Number.isInteger(z.row)) return err(`zones[${i}] needs integer col and row`);
    for (let j = 0; j < i; j++) {
      const a = zoneBox(zones[j]), b = zoneBox(z);
      if (a.c1 < b.c2 && b.c1 < a.c2 && a.r1 < b.r2 && b.r1 < a.r2) warn(`zones "${zones[j].id || j}" and "${z.id || i}" overlap; give each zone its own cells`);
    }
  });

  const stateIds = new Set();
  states.forEach((s, i) => {
    if (!s || !s.id) return err(`states[${i}] needs an id`);
    if (stateIds.has(s.id)) err(`duplicate state id "${s.id}"`);
    stateIds.add(s.id);
    if (s.color && !COLORS.has(s.color)) warn(`state "${s.id}": unknown color "${s.color}"; known: ${[...COLORS].join(", ")}`);
  });

  const endOk = (end) => {
    if (typeof end !== "string") return false;
    const i = end.indexOf(".");
    return i < 0 ? nodeIds.has(end) : tableIds.has(end);
  };
  const edgeIds = new Set();
  edges.forEach((e, i) => {
    const at = `edges[${i}]`;
    if (!e || !e.id || !ID.test(e.id)) return err(`${at}.id "${e && e.id}" must match ${ID}`);
    if (edgeIds.has(e.id) || nodeIds.has(e.id)) err(`duplicate id "${e.id}" (edge ids must differ from each other and from node ids)`);
    edgeIds.add(e.id);
    if (!endOk(e.from)) err(`edge "${e.id}": from "${e.from}" is not a node or node.table`);
    if (!endOk(e.to)) err(`edge "${e.id}": to "${e.to}" is not a node or node.table`);
    if (endOk(e.from) && endOk(e.to) && e.from.split(".")[0] === e.to.split(".")[0]) err(`edge "${e.id}" starts and ends on the same node; self-loops are not drawn`);
    if (e.state !== undefined && states.length && !stateIds.has(e.state)) err(`edge "${e.id}": unknown state "${e.state}"`);
    if (e.label && e.label.length > 28) warn(`edge "${e.id}": label has ${e.label.length} chars; keep it under 28 and put the rest in detail`);
    if (e.labelAt !== undefined && (typeof e.labelAt !== "number" || e.labelAt < 0 || e.labelAt > 1)) err(`edge "${e.id}": labelAt must be a number from 0 to 1`);
  });

  // References from the explanation sections to the diagram.
  const refs = (at, o) => {
    arr(o.nodes).forEach((id) => { if (!nodeIds.has(id)) err(`${at}: unknown node "${id}"`); });
    arr(o.edges).forEach((id) => { if (!edgeIds.has(id)) err(`${at}: unknown edge "${id}"`); });
    arr(o.tables).forEach((id) => { if (!tableIds.has(id)) err(`${at}: unknown table "${id}" (use node.table)`); });
  };

  const usedEdges = new Set();
  const usedNodes = new Set();
  const flowSteps = new Map();
  const flowIds = new Set(["overview"]);
  flows.forEach((f, i) => {
    const at = `flows[${i}]`;
    if (!f || !f.id || !ID.test(f.id)) return err(`${at}.id must match ${ID}`);
    if (flowIds.has(f.id)) err(`duplicate flow id "${f.id}" ("overview" is reserved)`);
    flowIds.add(f.id);
    if (!f.title) warn(`flow "${f.id}" has no title`);
    if (!Array.isArray(f.steps) || !f.steps.length) return err(`flow "${f.id}" needs at least one step`);
    flowSteps.set(f.id, f.steps.length);
    f.steps.forEach((s, j) => {
      const sat = `flow "${f.id}" step ${j + 1}`;
      if (!s.title) warn(`${sat} has no title`);
      if (!s.text) warn(`${sat} has no text`);
      refs(sat, s);
      arr(s.edges).forEach((id) => usedEdges.add(id));
      arr(s.nodes).forEach((id) => usedNodes.add(id));
      if (!arr(s.nodes).length && !arr(s.edges).length && !arr(s.tables).length) warn(`${sat} highlights nothing`);
      if (s.text && String(s.text).length > STEP_TEXT_MAX) hint(`${sat}: text has ${String(s.text).length} chars; split the step or move detail into the node`);
    });
  });
  if (flows.length > 9) warn(`${flows.length} flows; only the first 9 get number keys`);

  const section = (name, check) => {
    const seen = new Set();
    arr(blueprint[name]).forEach((o, i) => {
      const at = `${name}[${i}]`;
      if (!o || typeof o !== "object") return err(`${at} must be an object`);
      if (!o.id || !ID.test(o.id)) return err(`${at}.id "${o.id}" must match ${ID}`);
      if (seen.has(o.id)) err(`duplicate ${name} id "${o.id}"`);
      seen.add(o.id);
      if (!o.title) warn(`${name} "${o.id}" has no title`);
      refs(`${name} "${o.id}"`, o);
      check(o, `${name} "${o.id}"`);
    });
    return seen;
  };

  const refOwner = new Map();
  const decisionIds = section("decisions", (d, at) => {
    if (!d.why) warn(`${at} has no why; a decision without its reason explains nothing`);
    if (fromSources && !d.source && !d.inferred) warn(`${at} names no source and is not marked inferred`);
    if (d.ref === undefined) return;
    const list = [].concat(d.ref);
    if (!list.length || list.some((r) => typeof r !== "string" || !r)) return err(`${at}: ref must be a string or a non-empty list of strings`);
    list.forEach((r) => {
      if (refOwner.has(r)) err(`${at}: ref "${r}" is also on decision "${refOwner.get(r)}"`);
      else refOwner.set(r, d.id);
    });
  });
  const failureIds = section("failures", (f, at) => {
    if (!f.effect) warn(`${at} has no effect; say what the user or the system sees`);
    if (fromSources && !f.source && !f.inferred) warn(`${at} names no source and is not marked inferred`);
    if (!arr(f.nodes).length && !arr(f.edges).length && !arr(f.tables).length) warn(`${at} highlights nothing`);
  });
  section("lifecycles", (l, at) => {
    if (l.table !== undefined && !tableIds.has(l.table)) err(`${at}: unknown table "${l.table}" (use node.table)`);
    const ids = new Set();
    arr(l.states).forEach((s, j) => {
      if (!s || !s.id) return err(`${at} states[${j}] needs an id`);
      if (ids.has(s.id)) err(`${at}: duplicate state "${s.id}"`);
      ids.add(s.id);
      if (s.tone && !TONES.has(s.tone)) warn(`${at}: state "${s.id}" has unknown tone "${s.tone}"`);
    });
    if (ids.size < 2) err(`${at} needs at least 2 states`);
    arr(l.transitions).forEach((t, j) => {
      const tat = `${at} transitions[${j}]`;
      if (!ids.has(t.from)) err(`${tat}: from "${t.from}" is not a state`);
      if (!ids.has(t.to)) err(`${tat}: to "${t.to}" is not a state`);
      if (t.by !== undefined && !nodeIds.has(t.by) && !edgeIds.has(t.by)) err(`${tat}: by "${t.by}" is not a node or an edge`);
    });
  });

  for (const [i, n] of nodes.entries()) {
    if (!n || !n.detail) continue;
    arr(n.detail.decisions).forEach((d) => {
      if (typeof d !== "string") err(`nodes[${i}].detail.decisions must be strings`);
      else if (refOwner.size && !decisionIds.has(d) && !refOwner.has(d) && /^[A-Z]+-?\d+$/.test(d)) warn(`node "${n.id}": decision "${d}" is not a decision id or ref`);
    });
  }

  // covers: what the source design document names. Each item must appear somewhere in the blueprint, caveats included.
  if (blueprint.covers !== undefined) {
    if (!Array.isArray(blueprint.covers)) err("covers must be a list of strings");
    else {
      const { covers, ...rest } = blueprint;
      const text = walkStrings(rest, "", []).map(([, v]) => v).join("\n").toLowerCase();
      const missing = covers.filter((c) => typeof c === "string" && !refOwner.has(c) && !text.includes(c.toLowerCase()));
      if (missing.length) warn(`covers: ${missing.length} of ${covers.length} item(s) are not in the blueprint; add each, or list it in caveats as left out: ${missing.join(", ")}`);
    }
  }

  const targetOk = (t) => {
    if (typeof t !== "string") return false;
    const c = t.indexOf(":");
    if (c > 0) {
      const kind = t.slice(0, c), id = t.slice(c + 1);
      if (kind === "node") return nodeIds.has(id);
      if (kind === "table") return tableIds.has(id);
      if (kind === "edge") return edgeIds.has(id);
      if (kind === "decision") return decisionIds.has(id);
      if (kind === "failure") return failureIds.has(id);
      if (kind === "anim") return animIds.has(id);
      if (kind === "module") return moduleOk(id);
      return false;
    }
    const [flow, step] = t.split("/");
    if (!flowSteps.has(flow)) return false;
    if (step === undefined) return true;
    return /^\d+$/.test(step) && +step >= 1 && +step <= flowSteps.get(flow);
  };
  // Animations: optional. Each flow (or the overview) shows at most one, in a third view beside Map and Sequence.
  const animIds = new Set();
  const animFlow = new Map();
  if (blueprint.animations !== undefined && !Array.isArray(blueprint.animations)) err("animations must be an array");
  arr(blueprint.animations).forEach((a, i) => {
    const at = `animations[${i}]`;
    if (!a || typeof a !== "object") return err(`${at} must be an object`);
    if (!a.id || !ID.test(a.id)) return err(`${at}.id "${a.id}" must match ${ID}`);
    if (animIds.has(a.id)) err(`duplicate animation id "${a.id}"`);
    animIds.add(a.id);
    if (!a.title || typeof a.title !== "string") err(`animation "${a.id}" needs a title`);
    const src = a.src;
    if (typeof src !== "string" || !src) err(`animation "${a.id}" needs src, an HTML file path relative to the blueprint`);
    else if (/^[a-z][a-z0-9+.-]*:/i.test(src) || src.startsWith("//")) err(`animation "${a.id}": src "${src}" must be a local file, not a URL`);
    else if (isAbsolute(src) || normalize(src).split(/[\\/]/).includes("..")) err(`animation "${a.id}": src "${src}" must stay inside the blueprint's folder`);
    else if (!/\.html?$/i.test(src)) err(`animation "${a.id}": src "${src}" must be an .html file`);
    if (a.flows !== undefined && !Array.isArray(a.flows)) err(`animation "${a.id}": flows must be an array of flow ids`);
    const shownOn = a.flows === undefined ? ["overview"] : arr(a.flows);
    if (Array.isArray(a.flows) && !a.flows.length) warn(`animation "${a.id}" has an empty flows list, so no flow shows it; leave flows out to show it on the overview`);
    shownOn.forEach((fid) => {
      if (!flowIds.has(fid) || (fid === "overview" && blueprint.overview === false)) return err(`animation "${a.id}": flow "${fid}" does not exist`);
      if (animFlow.has(fid)) err(`flow "${fid}" has two animations ("${animFlow.get(fid)}" and "${a.id}"); a flow shows at most one`);
      else animFlow.set(fid, a.id);
    });
  });

  arr(blueprint.questions).forEach((q, i) => {
    const at = `questions[${i}]`;
    if (!q || !q.q || !q.a) return err(`${at} needs q and a`);
    if (q.show !== undefined && !targetOk(q.show)) err(`${at}: show "${q.show}" is not a flow, flow/step, or node:, table:, edge:, decision:, failure:, anim: or module: target`);
  });

  if (blueprint.access) {
    const cols = arr(blueprint.access.columns).length;
    arr(blueprint.access.rows).forEach((r, i) => {
      if (arr(r.cells).length !== cols) err(`access.rows[${i}] has ${arr(r.cells).length} cells but there are ${cols} columns`);
    });
  }

  for (const [path, s] of walkStrings(blueprint, "", [])) {
    for (const [re, what] of SECRET_PATTERNS) {
      if (re.test(s)) { warn(`${path} looks like it holds ${what}; remove it before you share the diagram`); break; }
    }
  }

  // Explanation gaps. These read as advice to the agent that wrote the blueprint.
  if (!blueprint.overview || !blueprint.overview.text) hint("overview.text is empty; say in 2 or 3 paragraphs how the parts work together");
  if (blueprint.overview && !arr(blueprint.overview.points).length) hint("overview.points is empty; add 3 to 5 key ideas a reader must hold to understand the system");
  if (flows.length < 2) hint(`${flows.length} flow(s); most systems need 2 to 6 to explain their main scenarios`);
  if (!arr(blueprint.decisions).length) hint("no decisions; add the 2 to 5 choices that shaped the design, each with its reason and cost");
  if (!arr(blueprint.failures).length) hint("no failures; add what happens when the main dependencies fail, and how the system recovers");
  if (!arr(blueprint.questions).length) hint("no questions; add 3 to 6 questions a newcomer asks, each with a short answer and a show target");
  edges.forEach((e) => { if (e && e.id && !usedEdges.has(e.id)) hint(`edge "${e.id}" is in no flow; readers see it only in the overview`); });
  const touched = new Set(usedNodes);
  edges.forEach((e) => { if (e && typeof e.from === "string" && typeof e.to === "string") { touched.add(e.from.split(".")[0]); touched.add(e.to.split(".")[0]); } });
  nodes.forEach((n) => { if (n && n.id && !touched.has(n.id)) hint(`node "${n.id}" has no edges and is in no flow; connect it or remove it`); });
  if (!moduleIds.size && nodes.length > SPLIT_HINT_NODES) hint(`${nodes.length} nodes; at summary depth, a system this big reads better split into modules (see "Modules" in SKILL.md)`);

  let layout = null;
  if (!errors.length) {
    layout = loadLayout().compute(blueprint);
    layout.warnings.forEach((w) => warn(`layout: ${w}`));
  }
  return { errors, warnings, hints, layout };
}

// Reads the HTML file of each animation, relative to baseDir (the blueprint's folder).
// Returns { errors, warnings, html } where html maps an animation id to its content.
export function loadAnimations(blueprint, baseDir) {
  const errors = [];
  const warnings = [];
  const html = new Map();
  const root = resolve(baseDir);
  for (const a of arr(blueprint && blueprint.animations)) {
    if (!a || !a.id || typeof a.src !== "string") continue;
    const file = resolve(root, a.src);
    if (file !== root && !file.startsWith(root + sep)) continue;
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch (e) {
      errors.push(`animation "${a.id}": cannot read ${a.src} (${e.code || e.message})`);
      continue;
    }
    const bytes = Buffer.byteLength(text);
    if (bytes > ANIM_MAX_BYTES) { errors.push(`animation "${a.id}": ${a.src} is ${Math.round(bytes / 1024)} KB; the limit is ${ANIM_MAX_BYTES / 1024} KB`); continue; }
    if (bytes > ANIM_WARN_BYTES) warnings.push(`animation "${a.id}": ${a.src} is ${Math.round(bytes / 1024)} KB; keep animations small`);
    if (/(?:\b(?:src|href)\s*=\s*["']?|url\(\s*["']?|@import\s+["'])(?:https?:)?\/\//i.test(text)) {
      warnings.push(`animation "${a.id}": ${a.src} loads something from the network; the page blocks it, so inline it`);
    }
    for (const [re, what] of SECRET_PATTERNS) {
      if (re.test(text)) { warnings.push(`animation "${a.id}": ${a.src} looks like it holds ${what}; remove it before you share the diagram`); break; }
    }
    html.set(a.id, text);
  }
  return { errors, warnings, html };
}

// An animation runs in a sandboxed frame; this policy also stops it from reaching the network.
const ANIM_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:">`;
// The page can't see events inside the sandboxed frame, so this bridge sends it the
// ones it zooms, pans and steps with: the wheel, a drag while zoomed in, and the keys.
// While zoomed in it shows the hand cursor over everything in the frame.
// A sideways wheel pans it when zoomed in. Wheeling out of, or sideways in, a frame
// that is not zoomed in is left to scroll the page.
// Drags use screen coordinates, which don't move as the frame moves.
const ANIM_BRIDGE = `<script>(function(){
var P=parent,z=false,d=null,sup=false,root=document.documentElement,st=document.createElement("style");
st.textContent="html.bp-zoomed,html.bp-zoomed *{cursor:grab!important;touch-action:none!important}html.bp-grabbing,html.bp-grabbing *{cursor:grabbing!important}";(document.head||root).appendChild(st);
function send(m){P.postMessage(m,"*")}
addEventListener("message",function(e){if(e.source===P&&e.data&&e.data.type==="blueprint-zoom"){z=!!e.data.zoomed;root.classList.toggle("bp-zoomed",z)}});
addEventListener("wheel",function(e){var k=e.deltaMode===1?16:e.deltaMode===2?400:1,dx=e.deltaX*k,dy=e.deltaY*k,side=Math.abs(dx)>Math.abs(dy);if(!z&&(side||dy>0))return;e.preventDefault();send({type:"blueprint-wheel",dx:dx,dy:dy,x:e.clientX,y:e.clientY})},{passive:false});
addEventListener("pointerdown",function(e){if(e.button!==0||!z)return;e.preventDefault();d={x:e.screenX,y:e.screenY,moved:false};root.classList.add("bp-grabbing");send({type:"blueprint-drag",phase:"down",x:e.screenX,y:e.screenY})});
addEventListener("pointermove",function(e){if(!d)return;if(Math.abs(e.screenX-d.x)+Math.abs(e.screenY-d.y)>4)d.moved=true;send({type:"blueprint-drag",phase:"move",x:e.screenX,y:e.screenY})});
function up(){if(!d)return;sup=d.moved;d=null;root.classList.remove("bp-grabbing");send({type:"blueprint-drag",phase:"up"});setTimeout(function(){sup=false},0)}
addEventListener("pointerup",up);addEventListener("pointercancel",up);
addEventListener("click",function(e){if(sup){e.stopPropagation();e.preventDefault()}},true);
addEventListener("keydown",function(e){if(e.defaultPrevented||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))return;send({type:"blueprint-key",key:e.key,ctrlKey:e.ctrlKey,metaKey:e.metaKey,altKey:e.altKey})});
})()</script>`;
const ANIM_HEAD = ANIM_CSP + ANIM_BRIDGE;
const withCsp = (h) => (/<head(?:\s[^>]*)?>/i.test(h) ? h.replace(/<head(?:\s[^>]*)?>/i, (m) => m + ANIM_HEAD) : ANIM_HEAD + h);

// Returns a copy of the blueprint with each animation's HTML, from loadAnimations, inside it.
export function embedAnimations(blueprint, html) {
  if (!Array.isArray(blueprint.animations)) return blueprint;
  return { ...blueprint, animations: blueprint.animations.map((a) => ({ ...a, html: withCsp((a && html.get(a.id)) ?? "") })) };
}

export function readBlueprint(path) {
  const raw = readFileSync(path, "utf8");
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error(`${path} is not valid JSON: ${e.message}`);
  }
}

export function report({ errors, warnings, hints = [] }, out = console) {
  errors.forEach((m) => out.error(`error: ${m}`));
  warnings.forEach((m) => out.error(`warning: ${m}`));
  hints.forEach((m) => out.error(`hint: ${m}`));
  out.error(`${errors.length} error(s), ${warnings.length} warning(s), ${hints.length} hint(s)`);
}

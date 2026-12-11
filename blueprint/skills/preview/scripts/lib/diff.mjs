// Compares two blueprints (schema 1) by id and says what was added, removed
// and changed. Layout fields and line numbers are ignored: an edit elsewhere in
// a file moves line numbers, and moving a box is not a change to the system.

const arr = (v) => (Array.isArray(v) ? v : []);

const NODE_LAYOUT = new Set(["col", "row", "colSpan", "rowSpan", "tables"]);
const EDGE_LAYOUT = new Set(["fromSide", "toSide", "labelAt", "labelDx", "labelDy"]);

// Drops line numbers from file references and "path:line" sources, recursively.
function normalize(value, key) {
  if (Array.isArray(value)) return value.map((v) => normalize(v, key));
  if (value && typeof value === "object") {
    const out = {};
    for (const k of Object.keys(value).sort()) {
      if (k === "line" && typeof value[k] === "number") continue;
      out[k] = normalize(value[k], k);
    }
    return out;
  }
  if (typeof value === "string" && key === "source") return value.replace(/:\d+(?:-\d+)?$/, "");
  return value;
}

const same = (a, b) => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));

function without(obj, skip) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) if (!skip.has(k)) out[k] = v;
  return out;
}

const short = (v) => {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > 60 ? s.slice(0, 57) + "…" : s;
};

// What differs between two versions of one item, as short readable strings.
function describe(before, after) {
  const out = [];
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  for (const k of [...keys].sort()) {
    const a = before ? before[k] : undefined;
    const b = after ? after[k] : undefined;
    if (same(a, b)) continue;
    if (k === "detail") {
      out.push(...describe(a || {}, b || {}));
      continue;
    }
    if (k === "facts") {
      const byLabel = (list) => new Map(arr(list).map((f) => [f.label, f.value]));
      const fa = byLabel(a), fb = byLabel(b);
      for (const [label, v] of fb) {
        if (!fa.has(label)) out.push(`${label}: added (${short(v)})`);
        else if (!same(fa.get(label), v)) out.push(`${label}: ${short(fa.get(label))} → ${short(v)}`);
      }
      for (const label of fa.keys()) if (!fb.has(label)) out.push(`${label}: removed`);
      continue;
    }
    if (a === undefined) out.push(`${k}: added`);
    else if (b === undefined) out.push(`${k}: removed`);
    else if (typeof a === "string" && typeof b === "string" && Math.max(a.length, b.length) > 40) out.push(`${k}: reworded`);
    else if (typeof a !== "object" && typeof b !== "object") out.push(`${k}: ${short(a)} → ${short(b)}`);
    else if (Array.isArray(a) && Array.isArray(b) && [...a, ...b].every((x) => typeof x === "string")) {
      const plus = b.filter((x) => !a.includes(x)), minus = a.filter((x) => !b.includes(x));
      const parts = [...plus.map((x) => `+ ${short(x)}`), ...minus.map((x) => `− ${short(x)}`)];
      out.push(`${k}: ${parts.length && parts.join(", ").length <= 120 ? parts.join(", ") : parts.length ? `${plus.length} added, ${minus.length} removed` : "reordered"}`);
    }
    else out.push(`${k}: changed`);
  }
  return out;
}

function byKey(list, key) {
  const m = new Map();
  arr(list).forEach((x) => { if (x && x[key] !== undefined && !m.has(x[key])) m.set(x[key], x); });
  return m;
}

// Generic id-keyed section diff. `strip` removes fields that don't count.
function section(before, after, key = "id", strip = new Set()) {
  const a = byKey(before, key), b = byKey(after, key);
  const added = [], removed = [], changed = [];
  for (const [id, item] of b) {
    if (!a.has(id)) added.push(id);
    else {
      const x = without(a.get(id), strip), y = without(item, strip);
      if (!same(x, y)) changed.push({ id, fields: describe(x, y) });
    }
  }
  for (const id of a.keys()) if (!b.has(id)) removed.push(id);
  return { added, removed, changed };
}

function tablesOf(blueprint) {
  const out = [];
  arr(blueprint.nodes).forEach((n) => arr(n && n.tables).forEach((t) => { if (t && t.id) out.push({ ...t, id: `${n.id}.${t.id}` }); }));
  return out;
}

// Steps are matched by id, then by title, then by position.
function matchSteps(before, after) {
  const pairs = [];
  const usedA = new Set();
  const take = (bi, ai) => { pairs.push([ai, bi]); usedA.add(ai); };
  const pending = [];
  after.forEach((s, bi) => {
    const ai = s && s.id ? before.findIndex((x, i) => !usedA.has(i) && x && x.id === s.id) : -1;
    if (ai >= 0) take(bi, ai); else pending.push(bi);
  });
  const pending2 = [];
  pending.forEach((bi) => {
    const t = after[bi] && after[bi].title;
    const ai = t ? before.findIndex((x, i) => !usedA.has(i) && x && x.title === t) : -1;
    if (ai >= 0) take(bi, ai); else pending2.push(bi);
  });
  const unmatched = [];
  pending2.forEach((bi) => {
    if (bi < before.length && !usedA.has(bi) && !(before[bi] && before[bi].id && after[bi].id && before[bi].id !== after[bi].id)) take(bi, bi);
    else unmatched.push(bi);
  });
  return { pairs, added: unmatched, removed: before.map((_, i) => i).filter((i) => !usedA.has(i)) };
}

function flowsDiff(before, after) {
  const a = byKey(before, "id"), b = byKey(after, "id");
  const added = [], removed = [], changed = [];
  for (const [id, f] of b) {
    if (!a.has(id)) { added.push(id); continue; }
    const old = a.get(id);
    const sa = arr(old.steps), sb = arr(f.steps);
    const m = matchSteps(sa, sb);
    const steps = {
      added: m.added,
      removed: m.removed.map((i) => ({ index: i, title: sa[i] && sa[i].title })),
      changed: m.pairs.filter(([ai, bi]) => !same(sa[ai], sb[bi])).map(([ai, bi]) => ({ index: bi, fields: describe(sa[ai], sb[bi]) })).sort((x, y) => x.index - y.index),
    };
    const head = describe(without(old, new Set(["steps"])), without(f, new Set(["steps"])));
    const order = m.pairs.slice().sort((x, y) => x[1] - y[1]).map(([ai]) => ai);
    if (order.some((ai, i) => i > 0 && ai < order[i - 1])) head.push("steps: reordered");
    if (head.length || steps.added.length || steps.removed.length || steps.changed.length) changed.push({ id, fields: head, steps });
  }
  for (const id of a.keys()) if (!b.has(id)) removed.push(id);
  return { added, removed, changed };
}

const empty = (s) => !s.added.length && !s.removed.length && !s.changed.length;

// Returns { empty, nodes, tables, edges, flows, decisions, failures, lifecycles,
// questions, numbers, glossary, animations, access, overview, moved }.
export function diffBlueprints(before, after) {
  const d = {
    nodes: section(before.nodes, after.nodes, "id", NODE_LAYOUT),
    tables: section(tablesOf(before), tablesOf(after)),
    edges: section(before.edges, after.edges, "id", EDGE_LAYOUT),
    flows: flowsDiff(arr(before.flows), arr(after.flows)),
    decisions: section(before.decisions, after.decisions),
    failures: section(before.failures, after.failures),
    lifecycles: section(before.lifecycles, after.lifecycles),
    questions: section(before.questions, after.questions, "q"),
    numbers: section(before.numbers, after.numbers, "label"),
    glossary: section(before.glossary, after.glossary, "term"),
    animations: section(before.animations, after.animations),
    access: !same(before.access, after.access),
    overview: !same(before.overview, after.overview),
  };
  // Nodes kept but placed in another cell: not a change, but it makes the
  // comparison hard to read.
  const a = byKey(before.nodes, "id");
  d.moved = arr(after.nodes).filter((n) => {
    const o = n && a.get(n.id);
    return o && ["col", "row", "colSpan", "rowSpan"].some((k) => (o[k] ?? (k.endsWith("Span") ? 1 : undefined)) !== (n[k] ?? (k.endsWith("Span") ? 1 : undefined)));
  }).map((n) => n.id);
  d.empty = ["nodes", "tables", "edges", "flows", "decisions", "failures", "lifecycles", "questions", "numbers", "glossary", "animations"].every((k) => empty(d[k])) && !d.access && !d.overview;
  return d;
}

// Totals by kind of change, for summaries.
export function counts(d) {
  const keys = ["nodes", "tables", "edges", "flows", "decisions", "failures", "lifecycles"];
  const c = { added: 0, removed: 0, changed: 0 };
  keys.forEach((k) => { c.added += d[k].added.length; c.removed += d[k].removed.length; c.changed += d[k].changed.length; });
  return c;
}

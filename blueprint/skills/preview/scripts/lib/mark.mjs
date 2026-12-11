// Builds the "After + marks" blueprint: the after blueprint, plus what the change
// removes (kept in its old place so the page can draw it as a ghost), plus
// callouts that say what is new or changed. The page draws it with unfold's
// renderer, unchanged; the overlay adds the visual marks by id.

const arr = (v) => (Array.isArray(v) ? v : []);
const clone = (v) => JSON.parse(JSON.stringify(v));

function cellsOf(n) {
  const out = [];
  for (let c = n.col; c < n.col + (n.colSpan || 1); c++) for (let r = n.row; r < n.row + (n.rowSpan || 1); r++) out.push(`${c},${r}`);
  return out;
}

// Puts a change note in front of an item's callout. An existing callout moves
// to the first point so nothing the blueprint said is lost.
function note(detailHolder, tone, text) {
  const d = (detailHolder.detail = detailHolder.detail || {});
  if (d.callout && d.callout.text) d.points = [d.callout.text, ...arr(d.points)];
  d.callout = { tone, text };
}

function stepNote(step, tone, text) {
  if (step.callout && step.callout.text) step.text = [step.text, step.callout.text].filter(Boolean).join("\n\n");
  step.callout = { tone, text };
}

const list = (fields, max = 6) => {
  const f = arr(fields);
  if (!f.length) return "";
  const shown = f.slice(0, max).map((s) => s.replace(/`/g, "'")).join("; ");
  return f.length > max ? `${shown}; and ${f.length - max} more` : shown;
};

const changedText = (fields) => `**Changed:** ${list(fields)}`.trim();

// Returns { blueprint, marks, warnings }. `marks` lists the ids the overlay marks:
// { nodes, edges, tables, flows: { added, removed, changed } } with flow ids.
export function buildMarked(before, after, diff, change = {}) {
  const m = clone(after);
  const warnings = [];
  const marks = {
    nodes: { added: [...diff.nodes.added], removed: [], changed: diff.nodes.changed.map((c) => c.id) },
    edges: { added: [...diff.edges.added], removed: [], changed: diff.edges.changed.map((c) => c.id) },
    tables: { added: [...diff.tables.added], removed: [], changed: diff.tables.changed.map((c) => c.id) },
    flows: { added: [...diff.flows.added], removed: [], changed: diff.flows.changed.map((c) => c.id) },
  };
  m.nodes = arr(m.nodes);
  m.edges = arr(m.edges);

  // Removed nodes go back in their old cells, unless an after node took the cell.
  const taken = new Map();
  m.nodes.forEach((n) => cellsOf(n).forEach((k) => taken.set(k, n.id)));
  const beforeNodes = new Map(arr(before.nodes).map((n) => [n.id, n]));
  diff.nodes.removed.forEach((id) => {
    const n = clone(beforeNodes.get(id));
    const clash = cellsOf(n).map((k) => taken.get(k)).find(Boolean);
    if (clash) {
      warnings.push(`removed node "${id}" can't be shown: "${clash}" now sits in its cell. Put new nodes in free cells`);
      return;
    }
    cellsOf(n).forEach((k) => taken.set(k, id));
    note(n, "warn", "**Removed by this change.**");
    m.nodes.push(n);
    marks.nodes.removed.push(id);
  });

  // Removed tables of nodes that still exist.
  const nodeById = new Map(m.nodes.map((n) => [n.id, n]));
  diff.tables.removed.forEach((key) => {
    const [nid, tid] = key.split(".");
    const owner = nodeById.get(nid);
    if (!owner) return;
    if (marks.nodes.removed.includes(nid)) { marks.tables.removed.push(key); return; }
    const t = clone(arr(beforeNodes.get(nid).tables).find((x) => x.id === tid));
    note(t, "warn", "**Removed by this change.**");
    owner.tables = [...arr(owner.tables), t];
    marks.tables.removed.push(key);
  });

  const hasEnd = (end) => {
    const [nid, tid] = String(end).split(".");
    const n = nodeById.get(nid);
    return !!n && (!tid || arr(n.tables).some((t) => t.id === tid));
  };
  const beforeEdges = new Map(arr(before.edges).map((e) => [e.id, e]));
  diff.edges.removed.forEach((id) => {
    const e = clone(beforeEdges.get(id));
    if (!hasEnd(e.from) || !hasEnd(e.to)) {
      warnings.push(`removed edge "${id}" can't be shown: one of its ends is not on the page`);
      return;
    }
    note(e, "warn", "**Removed by this change.**");
    m.edges.push(e);
    marks.edges.removed.push(id);
  });

  // Notes on new and changed parts.
  const changedById = (sec) => new Map(sec.changed.map((c) => [c.id, c.fields]));
  const nodeChanges = changedById(diff.nodes);
  m.nodes.forEach((n) => {
    if (diff.nodes.added.includes(n.id)) note(n, "ok", "**New in this change.**");
    else if (nodeChanges.has(n.id)) note(n, "info", changedText(nodeChanges.get(n.id)));
    arr(n.tables).forEach((t) => {
      const key = `${n.id}.${t.id}`;
      if (marks.tables.removed.includes(key)) return;
      if (diff.tables.added.includes(key) && !diff.nodes.added.includes(n.id)) note(t, "ok", "**New in this change.**");
      const c = diff.tables.changed.find((x) => x.id === key);
      if (c) note(t, "info", changedText(c.fields));
    });
  });
  const edgeChanges = changedById(diff.edges);
  m.edges.forEach((e) => {
    if (diff.edges.added.includes(e.id)) note(e, "ok", "**New in this change.**");
    else if (edgeChanges.has(e.id)) note(e, "info", changedText(edgeChanges.get(e.id)));
  });

  // Flows: new and changed steps get a callout; removed steps are named in the
  // step that now sits in their place.
  m.flows = arr(m.flows);
  m.flows.forEach((f) => {
    if (diff.flows.added.includes(f.id)) {
      f.summary = ["New in this change.", f.summary].filter(Boolean).join(" ");
      return;
    }
    const c = diff.flows.changed.find((x) => x.id === f.id);
    if (!c) return;
    const steps = arr(f.steps);
    c.steps.added.forEach((i) => steps[i] && stepNote(steps[i], "ok", "**New step in this change.**"));
    c.steps.changed.forEach((s) => steps[s.index] && stepNote(steps[s.index], "info", changedText(s.fields)));
    c.steps.removed.forEach((r) => {
      const at = steps[Math.min(r.index, steps.length - 1)];
      if (!at) return;
      const extra = `This change removes the step "${r.title || "untitled"}" that came ${r.index < steps.length ? "before this one" : "after this one"}.`;
      if (at.callout) at.callout.text += " " + extra;
      else stepNote(at, "warn", extra);
    });
  });
  const beforeFlows = new Map(arr(before.flows).map((f) => [f.id, f]));
  diff.flows.removed.forEach((id) => {
    const f = clone(beforeFlows.get(id));
    const known = new Set(m.edges.map((e) => e.id));
    f.steps = arr(f.steps).map((s) => ({ ...s, edges: arr(s.edges).filter((e) => known.has(e)), nodes: arr(s.nodes).filter((n) => nodeById.has(n)), tables: arr(s.tables).filter(hasEnd) }));
    if (!f.steps.length) return;
    f.summary = ["Removed by this change.", f.summary].filter(Boolean).join(" ");
    m.flows.push(f);
    marks.flows.removed.push(id);
  });

  // Removed decisions and failures stay readable, with a label in the title.
  const keepRemoved = (key) => {
    const old = new Map(arr(before[key]).map((x) => [x.id, x]));
    const nodesOk = (ids) => arr(ids).filter((n) => nodeById.has(n));
    const edgesOk = (ids) => arr(ids).filter((e) => m.edges.some((x) => x.id === e));
    diff[key].removed.forEach((id) => {
      const x = clone(old.get(id));
      x.title = `Removed: ${x.title || id}`;
      x.nodes = nodesOk(x.nodes);
      x.edges = edgesOk(x.edges);
      x.tables = arr(x.tables).filter(hasEnd);
      m[key] = [...arr(m[key]), x];
    });
    diff[key].added.forEach((id) => {
      const x = arr(m[key]).find((y) => y.id === id);
      if (x) x.title = `New: ${x.title || id}`;
    });
    diff[key].changed.forEach(({ id }) => {
      const x = arr(m[key]).find((y) => y.id === id);
      if (x) x.title = `Changed: ${x.title || id}`;
    });
  };
  keepRemoved("decisions");
  keepRemoved("failures");

  // Node and edge lookups in decisions and failures may point at removed parts
  // that could not be shown; drop those references.
  ["decisions", "failures"].forEach((key) => arr(m[key]).forEach((x) => {
    if (x.nodes) x.nodes = x.nodes.filter((n) => nodeById.has(n));
    if (x.edges) x.edges = x.edges.filter((e) => m.edges.some((y) => y.id === e));
  }));

  // The overview says what the change does before how the system works.
  if (m.overview !== false) {
    const ov = (m.overview = { ...(m.overview || {}) });
    const parts = [];
    if (change.summary) parts.push(change.summary);
    const bullets = [];
    const name = (sec, id) => {
      const find = (list) => arr(list).find((x) => x && x.id === id) || {};
      if (sec === "nodes") return find(m.nodes).title || find(before.nodes).title || id;
      if (sec === "flows") return find(m.flows).title || find(before.flows).title || id;
      return id;
    };
    const line = (label, sec, ids) => { if (ids.length) bullets.push(`- **${label}:** ${ids.map((id) => name(sec, id)).join(", ")}`); };
    line("New parts", "nodes", marks.nodes.added);
    line("Changed parts", "nodes", marks.nodes.changed);
    line("Removed parts", "nodes", diff.nodes.removed);
    line("New flows", "flows", marks.flows.added);
    line("Changed flows", "flows", marks.flows.changed);
    line("Removed flows", "flows", diff.flows.removed);
    if (diff.edges.added.length || diff.edges.removed.length || diff.edges.changed.length) {
      bullets.push(`- **Connections:** ${diff.edges.added.length} new, ${diff.edges.changed.length} changed, ${diff.edges.removed.length} removed`);
    }
    if (bullets.length) parts.push(bullets.join("\n"));
    if (change.url) parts.push(`[${change.title || change.url}](${change.url})`);
    if (ov.text) parts.push(ov.text);
    ov.title = change.title ? `What this change does: ${change.title}` : "What this change does";
    ov.text = parts.join("\n\n");
    ov.points = [...arr(change.points), ...arr(ov.points)].slice(0, 8);
  }
  if (change.base) m.subtitle = `After merging into ${change.base}${change.baseCommit ? " (" + String(change.baseCommit).slice(0, 7) + ")" : ""}. Marked: new, changed and removed parts.`;
  return { blueprint: m, marks, warnings };
}

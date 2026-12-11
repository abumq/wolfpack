// Reads and checks a research dossier (research.md), the Markdown that
// blueprint:research writes before unfold turns it into a blueprint. The format is
// in references/dossier-format.md. No dependencies beyond Node 18.
//
// What it checks: every source has an id, a tier, a date and a URL; every
// claim has a status and cites what it rests on; a verified claim rests on a
// primary source or on two secondary sources from different publishers; every
// flow step cites claims; every id that is cited exists.

import { readFileSync } from "node:fs";

export const MARKER = "<!-- blueprint:research dossier -->";
const SECTIONS = ["Sources", "Components", "Data", "Flows", "Decisions", "Failures", "Numbers", "Conflicts", "Gaps"];
const CLAIM_SECTIONS = new Set(["Components", "Data", "Decisions", "Failures", "Numbers"]);
const REQUIRED = ["Sources", "Components", "Flows", "Gaps"];
const STALE_YEARS = 5;

const CLAIM = /^-\s+(C\d+)\s+\[(V|I)\]\s+(.+?)\s*\(([^()]*)\)\s*$/;
const GAP = /^-\s+(G\d+)\s+\[\?\]\s+(.+)$/;
const STEP = /^\d+\.\s+(.+?)\s*\(([^()]*)\)\s*$/;
const IDS = /\b([CSG]\d+)\b/g;

export function readDossier(path) {
  return readFileSync(path, "utf8");
}

const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

// Splits the dossier into its parts. Lines keep their 1-based number.
export function parseDossier(text) {
  const lines = String(text || "").split("\n");
  const out = { marker: lines[0].trim() === MARKER, title: "", researched: "", sections: new Map(), sources: [], claims: [], gaps: [], flows: [], conflicts: [] };
  let section = null;
  let flow = null;
  let header = null;
  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    const n = i + 1;
    if (/^#\s/.test(line) && !out.title) out.title = line.replace(/^#\s+/, "");
    const r = /^-\s+\*\*Researched:\*\*\s*(\S+)/.exec(line);
    if (r) out.researched = r[1];
    const h2 = /^##\s+(.+)$/.exec(line);
    if (h2) {
      section = h2[1].trim();
      flow = null;
      header = null;
      if (!out.sections.has(section)) out.sections.set(section, n);
      return;
    }
    if (section === "Flows") {
      const h3 = /^###\s+(F\d+)\s+(.+)$/.exec(line);
      if (h3) {
        flow = { id: h3[1], title: h3[2].trim(), steps: [], line: n };
        out.flows.push(flow);
        return;
      }
      if (/^\d+\.\s/.test(line)) {
        const m = STEP.exec(line);
        if (!flow) out.flows.push((flow = { id: "", title: "", steps: [], line: n }));
        flow.steps.push(m ? { text: m[1], cites: [...m[2].matchAll(IDS)].map((x) => x[1]), line: n } : { text: line, cites: [], line: n });
      }
      return;
    }
    if (section === "Sources" && line.startsWith("|")) {
      const c = cells(line);
      if (!header) {
        header = c.map((x) => x.toLowerCase());
        return;
      }
      if (c.every((x) => /^:?-+:?$/.test(x))) return;
      const row = Object.fromEntries(header.map((h, j) => [h, c[j] ?? ""]));
      out.sources.push({ id: row.id, title: row.title, publisher: row.publisher, date: row.date, tier: row.tier, url: row.url, line: n });
      return;
    }
    if (section === "Gaps" && /^-\s/.test(line)) {
      const m = GAP.exec(line);
      out.gaps.push(m ? { id: m[1], text: m[2], line: n } : { id: "", text: line, line: n, bad: true });
      return;
    }
    if (section === "Conflicts" && /^-\s/.test(line)) {
      out.conflicts.push({ text: line, cites: [...line.matchAll(IDS)].map((x) => x[1]), line: n });
      return;
    }
    if (CLAIM_SECTIONS.has(section) && /^-\s/.test(line)) {
      const m = CLAIM.exec(line);
      if (!m) {
        out.claims.push({ id: "", section, line: n, bad: line });
        return;
      }
      const [, id, status, text, cite] = m;
      const from = /^from\s+([^:]+)(?::\s*(.*))?$/i.exec(cite.trim());
      const cites = [...(from ? from[1] : cite).matchAll(IDS)].map((x) => x[1]);
      out.claims.push({ id, status, text, cites, reason: from ? (from[2] || "").trim() : "", from: !!from, section, line: n });
    }
  });
  return out;
}

// A source date: "2024", "2024-03" or "2024-03-11", optionally followed by
// "(updated 2025-01)"; or "read 2026-12" for a page that shows no date, which
// counts as current. Returns { year, read } or null.
const DATE = /^(?:(read)\s+)?(\d{4})(?:-\d{2}){0,2}(?:\s*\(updated\s+(\d{4})(?:-\d{2}){0,2}\))?$/i;
const dateOf = (d) => {
  const m = DATE.exec(String(d || "").trim());
  return m ? { year: Number(m[3] || m[2]), read: !!m[1] } : null;
};
const yearOf = (d) => (dateOf(d) ? dateOf(d).year : null);

export function checkDossier(text) {
  const errors = [];
  const warnings = [];
  const hints = [];
  const err = (n, m) => errors.push(n ? `line ${n}: ${m}` : m);
  const warn = (n, m) => warnings.push(n ? `line ${n}: ${m}` : m);
  const hint = (n, m) => hints.push(n ? `line ${n}: ${m}` : m);
  const d = parseDossier(text);

  if (!d.marker) err(1, `the first line must be ${MARKER}`);
  if (!d.title) err(0, "the dossier needs a # title");
  if (!/^\d{4}(?:-\d{2}){0,2}$/.test(d.researched)) err(0, "the header needs `- **Researched:** YYYY-MM-DD`");
  for (const s of REQUIRED) if (!d.sections.has(s)) err(0, `missing section "## ${s}"`);
  for (const [s, n] of d.sections) if (!SECTIONS.includes(s)) warn(n, `unknown section "## ${s}"; known: ${SECTIONS.join(", ")}`);

  const sources = new Map();
  for (const s of d.sources) {
    if (!/^S\d+$/.test(s.id || "")) {
      err(s.line, `source id "${s.id}" must be S<number>`);
      continue;
    }
    if (sources.has(s.id)) err(s.line, `duplicate source ${s.id}`);
    sources.set(s.id, s);
    if (!/^https?:\/\/\S+$/.test(s.url || "")) err(s.line, `${s.id} needs a url (http or https)`);
    if (!["1", "2", "3"].includes(String(s.tier))) err(s.line, `${s.id}: tier must be 1, 2 or 3`);
    if (!s.title) err(s.line, `${s.id} needs a title`);
    if (!s.publisher) warn(s.line, `${s.id} names no publisher`);
    if (!dateOf(s.date)) warn(s.line, `${s.id}: date "${s.date}" is not YYYY[-MM[-DD]], "YYYY-MM (updated YYYY-MM)", or "read YYYY-MM" for a page that shows no date`);
  }
  if (!sources.size) err(0, "no sources: every claim needs one");

  const claims = new Map();
  const cited = new Set();
  const researchedYear = yearOf(d.researched);
  for (const c of d.claims) {
    if (c.bad !== undefined) {
      err(c.line, `a claim must read "- C<n> [V] text (S1, S2)" or "- C<n> [I] text (from C1, S2: reasoning)"`);
      continue;
    }
    if (claims.has(c.id)) err(c.line, `duplicate claim ${c.id}`);
    claims.set(c.id, c);
  }
  const gaps = new Map();
  for (const g of d.gaps) {
    if (g.bad) {
      err(g.line, `a gap must read "- G<n> [?] what is unknown. Searched: …"`);
      continue;
    }
    if (gaps.has(g.id)) err(g.line, `duplicate gap ${g.id}`);
    gaps.set(g.id, g);
    if (!/searched/i.test(g.text)) warn(g.line, `${g.id} doesn't say what was searched; say where you looked, so the next run doesn't repeat it`);
  }

  const known = (id) => sources.has(id) || claims.has(id) || gaps.has(id);
  for (const c of claims.values()) {
    for (const id of c.cites) {
      cited.add(id);
      if (!known(id)) err(c.line, `${c.id} cites ${id}, which is not in the dossier`);
    }
    if (c.status === "V") {
      if (c.from) err(c.line, `${c.id} is [V] but cites "from …" like an inference; a verified claim cites the sources that state it`);
      const srcs = c.cites.filter((id) => sources.has(id)).map((id) => sources.get(id));
      if (c.cites.some((id) => !id.startsWith("S"))) err(c.line, `${c.id} is [V] but cites a claim or gap; cite the sources that state it, or mark it [I]`);
      if (!srcs.length) {
        err(c.line, `${c.id} is [V] but cites no source`);
        continue;
      }
      const primary = srcs.some((s) => String(s.tier) === "1");
      const secondary = new Set(srcs.filter((s) => String(s.tier) === "2").map((s) => (s.publisher || s.id).toLowerCase()));
      if (!primary && !secondary.size) err(c.line, `${c.id} is [V] but rests only on tier 3 (community) sources; find a primary source or mark it [I]`);
      else if (!primary && secondary.size < 2) warn(c.line, `${c.id} is [V] on one secondary source; add a primary source or a second publisher, or mark it [I]`);
      // A claim that names a year is already dated ("as of 2019", "on 2021-01-04").
      const years = srcs.map((s) => yearOf(s.date)).filter(Boolean);
      if (researchedYear && years.length && Math.max(...years) <= researchedYear - STALE_YEARS && !/\b(?:19|20)\d{2}\b/.test(c.text)) {
        hint(c.line, `${c.id} rests only on sources from ${Math.max(...years)} or earlier; say "as of ${Math.max(...years)}" in the claim, or find a newer source`);
      }
    } else {
      if (!c.from) err(c.line, `${c.id} is [I]: cite what it is inferred from as "(from C1, S2: reasoning)"`);
      else if (!c.cites.length) err(c.line, `${c.id} is [I] but names nothing it is inferred from`);
      else if (!c.reason) warn(c.line, `${c.id} is [I] with no reasoning; say why the cited facts lead to it`);
      if (c.cites.includes(c.id)) err(c.line, `${c.id} is inferred from itself`);
    }
  }

  for (const f of d.flows) {
    if (!f.id) err(f.line, `a flow needs a heading "### F<n> Title" before its steps`);
    if (!f.steps.length) err(f.line, `${f.id || "flow"} has no numbered steps`);
    for (const s of f.steps) {
      if (!s.cites.length) {
        err(s.line, `a flow step must end with the claims it rests on, as "(C1, C4)"`);
        continue;
      }
      for (const id of s.cites) {
        cited.add(id);
        if (!known(id)) err(s.line, `step cites ${id}, which is not in the dossier`);
        else if (id.startsWith("S")) warn(s.line, `step cites source ${id} directly; cite the claim that rests on it`);
      }
    }
  }
  for (const c of d.conflicts) {
    c.cites.forEach((id) => {
      cited.add(id);
      if (!known(id)) err(c.line, `conflict cites ${id}, which is not in the dossier`);
    });
    if (!c.cites.some((id) => id.startsWith("S"))) warn(c.line, "a conflict names the sources that disagree, or the one source that contradicts itself");
  }

  for (const s of sources.values()) if (!cited.has(s.id)) hint(s.line, `${s.id} is cited by no claim; drop it, or add what it says`);
  if (!d.flows.length) warn(0, "no flows: without at least one ordered flow the blueprint can't show how the parts interact");
  if (claims.size && ![...claims.values()].some((c) => c.section === "Decisions")) hint(0, "no decisions: add the choices the sources explain, with their reasons, or a gap that says the sources give none");
  if (claims.size && ![...claims.values()].some((c) => c.section === "Failures")) hint(0, "no failures: add what the sources say happens when a part fails, or a gap");

  const all = [...claims.values()];
  const stats = {
    sources: sources.size,
    primary: [...sources.values()].filter((s) => String(s.tier) === "1").length,
    verified: all.filter((c) => c.status === "V").length,
    inferred: all.filter((c) => c.status === "I").length,
    gaps: gaps.size,
    flows: d.flows.length,
    conflicts: d.conflicts.length,
  };
  return { errors, warnings, hints, stats, dossier: d };
}

export function report({ errors, warnings, hints = [] }, out = console) {
  errors.forEach((m) => out.error(`error: ${m}`));
  warnings.forEach((m) => out.error(`warning: ${m}`));
  hints.forEach((m) => out.error(`hint: ${m}`));
}

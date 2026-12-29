#!/usr/bin/env node
// Usage: node blueprint-brief.mjs <blueprint.json | folder> [--repo <checkout>]
//
// Prints a blueprint (the data behind a page made by the blueprint plugin) as
// Markdown for an agent to read: what the system is, without the layout. With
// --repo it also says how the blueprint relates to that checkout: which of its
// files exist there, and which changed since the commit it was made from.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const list = (v) => (Array.isArray(v) ? v : []);
const text = (v) => (v == null ? "" : String(v).replace(/\s+/g, " ").trim());
const guess = (o) => (o.inferred ? " *(inferred)*" : "");

export function load(input) {
  let file = resolve(input);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "blueprint.json");
  if (!existsSync(file)) throw new Error(`no blueprint at ${file}`);
  const read = (path) => {
    try {
      return JSON.parse(readFileSync(path, "utf8"));
    } catch (e) {
      throw new Error(`${path} is not valid JSON: ${e.message}`);
    }
  };
  const main = read(file);
  if (!main || !Array.isArray(main.nodes)) {
    throw new Error(`${file} has no "nodes" list, so it isn't a blueprint`);
  }
  const pages = [{ id: null, data: main }];
  const missing = [];
  for (const m of list(main.modules)) {
    const id = String(m.id);
    const path = join(dirname(file), "modules", id, "blueprint.json");
    if (!/^[\w-]+$/.test(id) || !existsSync(path)) missing.push(id);
    else pages.push({ id, title: m.title, data: read(path) });
  }
  return { file, pages, missing };
}

// Every repository path the blueprint mentions, in files, sources and modules.
export function citedPaths(pages) {
  const found = new Set();
  const add = (p) => {
    const path = text(p).replace(/^\.\//, "");
    if (path && !isAbsolute(path) && !path.split("/").includes("..")) found.add(path);
  };
  const walk = (value, key) => {
    if (Array.isArray(value)) {
      for (const v of value) {
        if (key === "files" && typeof v === "string") add(v);
        else walk(v, key);
      }
    } else if (value && typeof value === "object") {
      if (key === "files") add(value.path);
      if (key === "modules") list(value.paths).forEach(add);
      for (const [k, v] of Object.entries(value)) {
        // A source is "path", "path:line", or free text such as "S3 (2023)".
        if (k === "source" && typeof v === "string") {
          const m = v.match(/^([\w@.-]+(?:\/[\w@.[\]-]+)+)(?::\d+(?:-\d+)?)?$/);
          if (m) add(m[1]);
        } else walk(v, k);
      }
    }
  };
  for (const p of pages) walk(p.data, "");
  return [...found].sort();
}

function git(repo, args) {
  try {
    return execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

export function standing(pages, repo) {
  const g = pages[0].data.generated || {};
  const paths = citedPaths(pages);
  const s = { evidence: g.evidence || "code", commit: text(g.commit), date: text(g.date), basis: text(g.basis), cited: paths.length };
  if (repo) {
    const present = paths.filter((p) => existsSync(join(repo, p)));
    s.present = present.length;
    s.absent = paths.filter((p) => !present.includes(p));
    s.commitKnown = /^[0-9a-f]{7,40}$/i.test(s.commit) && git(repo, ["cat-file", "-e", `${s.commit}^{commit}`]) !== null;
    if (s.commitKnown && paths.length) {
      const out = git(repo, ["diff", "--name-only", s.commit, "HEAD", "--", ...paths.map((p) => `:(top,literal)${p}`)]);
      if (out !== null) s.changed = out.split("\n").filter(Boolean);
    }
  }
  if (s.evidence === "public-sources") s.role = "reference";
  else if (!repo) s.role = "unknown";
  else if (s.commitKnown || (s.cited > 0 && s.present * 2 >= s.cited)) s.role = "map";
  else s.role = "target";
  return s;
}

const capped = (items, max = 30) =>
  items.slice(0, max).map((i) => `\`${i}\``).join(", ") + (items.length > max ? ` and ${items.length - max} more` : "");

function renderStanding(s, file, missing) {
  const why = {
    reference: "it was built from published sources about another system",
    map: "it describes code in this repository",
    target: "most of what it describes isn't in this repository",
    unknown: "run with --repo to compare it with a checkout",
  };
  const out = ["## Standing", "", `- File: \`${file}\``, `- Suggested role: **${s.role}** (${why[s.role]})`];
  const made = [s.date, s.commit && `commit ${s.commit}`, s.basis].filter(Boolean).join(", ");
  if (made) out.push(`- Made: ${made}`);
  if (s.present !== undefined) out.push(s.cited ? `- Files it cites that exist here: ${s.present} of ${s.cited}` : "- It cites no files");
  if (s.present && s.absent.length) out.push(`- Missing here: ${capped(s.absent)}`);
  if (s.changed) out.push(s.changed.length ? `- Changed since it was made, so check these: ${capped(s.changed)}` : "- None of its files changed since it was made");
  else if (s.present && !s.commitKnown) out.push("- Its commit isn't in this repository's history, so its age is unknown: check what you use");
  if (missing.length) out.push(`- Module pages not found: ${missing.join(", ")}`);
  return out;
}

const places = (files) =>
  list(files)
    .map((f) => (typeof f === "string" ? { path: f } : f))
    .filter((f) => f && f.path)
    .map((f) => `\`${text(f.path)}${f.line ? `:${f.line}` : ""}\`${f.note ? ` (${text(f.note)})` : ""}`)
    .join(", ");

function detail(d, pad) {
  if (!d) return [];
  const out = list(d.points).map((p) => `${pad}- ${text(p)}`);
  for (const f of list(d.facts)) out.push(`${pad}- ${text(f.label)}: ${text(f.value)}${f.source ? ` [${text(f.source)}]` : ""}`);
  if (d.callout) out.push(`${pad}- ${d.callout.tone === "unverified" ? "Unverified" : "Note"}: ${text(d.callout.text)}`);
  if (list(d.files).length) out.push(`${pad}- Files: ${places(d.files)}`);
  return out;
}

export function renderPage(d, level = "##") {
  const out = [];
  const names = new Map();
  for (const n of d.nodes) {
    names.set(n.id, text(n.title) || n.id);
    for (const t of list(n.tables)) names.set(`${n.id}.${t.id}`, `${text(n.title) || n.id} / ${text(t.name) || t.id}`);
  }
  const name = (id) => names.get(id) || id;
  const edges = new Map(list(d.edges).map((e) => [e.id, e]));
  const section = (title, rows) => {
    if (rows.length) out.push("", `${level} ${title}`, "", ...rows);
  };

  if (d.overview) {
    section("Overview", [
      ...String(d.overview.text || "").split(/\n{2,}/).map(text).filter(Boolean).flatMap((p, i) => (i ? ["", p] : [p])),
      ...(list(d.overview.points).length ? ["", ...list(d.overview.points).map((p) => `- ${text(p)}`)] : []),
      ...(list(d.overview.files).length ? ["", `Start reading at: ${places(d.overview.files)}`] : []),
    ]);
  }

  section("Parts", d.nodes.flatMap((n) => {
    const extra = [text(n.subtitle), text(n.meta), ...list(n.lines).map(text)].filter(Boolean).join("; ");
    const kind = [n.kind, n.external && n.kind !== "external" ? "external" : ""].filter(Boolean).join(", ");
    return [
      `- **${name(n.id)}**${kind ? ` (${kind})` : ""}${guess(n)}${n.detail?.summary ? `: ${text(n.detail.summary)}` : ""}${extra ? ` [${extra}]` : ""}`,
      ...detail(n.detail, "  "),
      ...list(n.tables).flatMap((t) => [
        `  - Table \`${text(t.name) || t.id}\`${guess(t)}${t.detail?.summary ? `: ${text(t.detail.summary)}` : ""}`,
        ...list(t.columns).map((c) => `    - \`${text(c.name)}\`${c.type ? ` ${text(c.type)}` : ""}${c.note ? `: ${text(c.note)}` : ""}`),
        ...detail(t.detail, "    "),
      ]),
    ];
  }));

  section("Connections", list(d.edges).flatMap((e) => [
    `- ${name(e.from)} ${e.bidirectional ? "↔" : "→"} ${name(e.to)}${e.label ? `: ${text(e.label)}` : ""}${guess(e)}${e.detail?.summary ? `. ${text(e.detail.summary)}` : ""}`,
    ...detail(e.detail, "  "),
  ]));

  section("Flows", list(d.flows).flatMap((f, i) => [
    ...(i ? [""] : []),
    `**${text(f.title) || f.id}**${f.summary ? `: ${text(f.summary)}` : ""}`,
    "",
    ...list(f.steps).flatMap((s, n) => {
      const moves = list(s.edges).map((id) => edges.get(id)).filter(Boolean).map((e) => `${name(e.from)} → ${name(e.to)}`).join(", ");
      const files = places(s.files);
      return [
        `${n + 1}. ${text(s.title)}${s.text ? `. ${text(s.text)}` : ""}${moves ? ` [${moves}]` : ""}`,
        ...(files ? [`   - Files: ${files}`] : []),
        ...(s.callout ? [`   - ${s.callout.tone === "unverified" ? "Unverified" : "Note"}: ${text(s.callout.text)}`] : []),
      ];
    }),
  ]));

  section("Decisions", list(d.decisions).map((x) => {
    const alternatives = list(x.alternatives).map(text).join("; ");
    return `- **${text(x.title) || x.id}**${guess(x)}${x.why ? `: ${text(x.why)}` : ""}${alternatives ? ` Instead of: ${alternatives}.` : ""}${x.cost ? ` Cost: ${text(x.cost)}` : ""}${x.source ? ` [${text(x.source)}]` : ""}`;
  }));

  section("When things fail", list(d.failures).map((x) =>
    `- **${text(x.title) || x.id}**${guess(x)}${x.effect ? `: ${text(x.effect)}` : ""} Recovery: ${text(x.recovery) || "none given."}${x.detect ? ` Noticed by: ${text(x.detect)}` : ""}${x.source ? ` [${text(x.source)}]` : ""}`));

  section("States", list(d.lifecycles).flatMap((l) => [
    `- **${text(l.title) || l.id}**${l.table ? ` (${name(l.table)}${l.column ? `, \`${text(l.column)}\`` : ""})` : ""}: ${list(l.states).map((s) => text(s.label) || s.id).join(", ")}`,
    ...list(l.transitions).map((t) => `  - ${t.from} → ${t.to}${t.label ? `: ${text(t.label)}` : ""}`),
  ]));

  const cell = (v) => text(v).replace(/\|/g, "\\|");
  if (d.access && list(d.access.rows).length) {
    const cols = list(d.access.columns);
    section("Who may do what", [
      `| | ${cols.map(cell).join(" | ")} |`,
      `|---|${cols.map(() => "---|").join("")}`,
      ...d.access.rows.map((r) => `| ${cell(r.label)} | ${list(r.cells).map(cell).join(" | ")} |`),
      ...(d.access.note ? ["", text(d.access.note)] : []),
    ]);
  }

  section("Numbers", list(d.numbers).map((n) => `- ${text(n.label)}: ${text(n.value)}${n.why ? `. ${text(n.why)}` : ""}${n.source ? ` [${text(n.source)}]` : ""}`));
  section("Questions and answers", list(d.questions).map((q) => `- ${text(q.q)} ${text(q.a)}`));
  section("Terms", list(d.glossary).map((g) => `- ${text(g.term)}: ${text(g.meaning)}`));
  section("Caveats", list(d.caveats).map((c) => `- ${text(c)}`));
  return out;
}

export function brief(input, repoArg) {
  const { file, pages, missing } = load(input);
  let repo = null;
  if (repoArg) {
    repo = git(resolve(repoArg), ["rev-parse", "--show-toplevel"]);
    if (!repo) throw new Error(`${repoArg} is not a git checkout`);
  }
  const shown = repo && !relative(repo, realpathSync(file)).startsWith("..") ? relative(repo, realpathSync(file)) : file;
  const main = pages[0].data;
  const out = [`# Blueprint: ${text(main.title) || basename(dirname(file))}`];
  if (main.subtitle) out.push("", text(main.subtitle));
  out.push("", ...renderStanding(standing(pages, repo), shown, missing));
  out.push(...renderPage(main));
  for (const p of pages.slice(1)) {
    out.push("", `## Module: ${text(p.title || p.data.title) || p.id}`);
    if (p.data.subtitle) out.push("", text(p.data.subtitle));
    out.push(...renderPage({ ...p.data, nodes: list(p.data.nodes) }, "###"));
  }
  return out.join("\n") + "\n";
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--repo");
  const repo = i < 0 ? undefined : args[i + 1];
  const input = args.find((a, n) => !a.startsWith("--") && (i < 0 || n !== i + 1));
  if (!input || (i >= 0 && !repo)) {
    console.error("usage: node blueprint-brief.mjs <blueprint.json | folder> [--repo <checkout>]");
    process.exit(2);
  }
  try {
    process.stdout.write(brief(input, repo));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}

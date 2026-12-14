// Checks a reconstruction design folder: design.md and chunks/NN-<slug>.md.
// Returns { errors, warnings, hints, stats }. No dependencies beyond Node 18.
//
// errors stop the build. warnings make the design hard to build from, and
// they fail a build unless --no-strict. hints point at gaps; they never fail a build.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { frontMatter, slug } from "./markdown.mjs";
import { ACCENTS, accentError } from "../../../unfold/scripts/lib/accent.mjs";

export const DESIGN_SECTIONS = [
  "Summary", "Scope", "Goals and non-goals", "System overview", "Platform contracts", "Data model", "Interfaces",
  "Components", "Flows", "Access and security", "Configuration", "Load and limits", "Failure modes and edge cases",
  "Design decisions", "As-built quirks", "Open questions", "Build plan", "Estimate", "Sources",
];
export const CHUNK_SECTIONS = ["Goal", "Depends on", "Scope", "Build steps", "Acceptance", "Estimate"];
export const FRONT_KEYS = ["title", "subject", "commit", "date", "target", "tier"];
export const TARGETS = ["same-stack", "portable"];
export const TIERS = ["small", "huge"];
export const CHUNK_LINES_MAX = 3000;
const CHUNK_FILE = /^(\d{2})-[a-z0-9][a-z0-9-]*\.md$/;

const SECRET_PATTERNS = [
  [/AKIA[0-9A-Z]{16}/, "an AWS access key id"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, "a GitHub token"],
  [/\bxox[abposr]-[A-Za-z0-9-]{10,}/, "a Slack token"],
  [/\bsk-[A-Za-z0-9_-]{20,}/, "an API secret key"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, "a JWT"],
  [/(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*["']?(?![<{$])[^\s"'`]{8,}/i, "a credential assignment"],
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@<{]+@/i, "a URL with a password"],
];

export function readDesignDir(dir) {
  const designPath = join(dir, "design.md");
  if (!existsSync(designPath)) throw new Error(`no design.md in ${dir}`);
  const text = readFileSync(designPath, "utf8").replace(/\r\n?/g, "\n");
  const chunksDir = join(dir, "chunks");
  const chunks = [];
  const strays = [];
  if (existsSync(chunksDir)) {
    for (const file of readdirSync(chunksDir).sort()) {
      if (!file.endsWith(".md")) continue;
      const m = CHUNK_FILE.exec(file);
      if (!m) {
        strays.push(file);
        continue;
      }
      chunks.push({ file, num: parseInt(m[1], 10), text: readFileSync(join(chunksDir, file), "utf8").replace(/\r\n?/g, "\n") });
    }
  }
  return { dir, design: { file: "design.md", text, ...frontMatter(text) }, chunks, strays };
}

// Splits a document into its headings, ignoring lines inside code fences.
export function outline(body) {
  const lines = body.split("\n");
  const heads = [];
  let fence = null;
  lines.forEach((l, i) => {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(l);
    if (f) {
      if (!fence) fence = f[1][0];
      else if (f[1][0] === fence) fence = null;
      return;
    }
    if (fence) return;
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l);
    if (h) heads.push({ level: h[1].length, text: h[2], line: i });
  });
  // Section bodies: from a heading to the next heading of the same or a higher level.
  for (const [k, h] of heads.entries()) {
    const end = heads.slice(k + 1).find((x) => x.level <= h.level);
    h.body = lines.slice(h.line + 1, end ? end.line : lines.length).join("\n");
  }
  return heads;
}

export function anchors(heads) {
  const seen = new Map();
  const out = new Set();
  for (const h of heads) {
    const s = slug(h.text);
    const n = seen.get(s) || 0;
    seen.set(s, n + 1);
    out.add(n ? `${s}-${n}` : s);
  }
  return out;
}

const hasContent = (text) => text.replace(/<!--[\s\S]*?-->/g, "").trim().length > 0;
const listItems = (text) => (text.match(/^\s*(?:[-*+]|\d+[.)])\s+\S/gm) || []).length;
const FILE_REF = /[\w.-]+\/[\w./-]*\.[\w]+:\d+|[\w-]+\.[a-z]{1,5}:\d+/;
const OTHER_REF = /https?:\/\/\S+|\bPR\s*#\d+|\bcommit\s+[0-9a-f]{7,}|\b[0-9a-f]{7,40}\b/i;
const count = (text, re) => (text.match(re) || []).length;

export function estimateOf(text) {
  const m = /~?\s*([\d][\d,_.]*)\s*(k)?\s*(?:changed\s+|new\s+|source\s+)?lines/i.exec(text);
  if (!m) return null;
  const n = parseFloat(m[1].replace(/[,_]/g, ""));
  return Math.round(m[2] ? n * 1000 : n);
}

export function checkDesign({ design, chunks, strays = [] }) {
  const errors = [];
  const warnings = [];
  const hints = [];
  const err = (m) => errors.push(m);
  const warn = (m) => warnings.push(m);
  const hint = (m) => hints.push(m);
  const stats = { chunks: chunks.length, decisions: 0, evidence: { evidenced: 0, inferred: 0, unknown: 0 }, markers: {}, estimate: null, chunkEstimate: 0, openQuestions: 0 };

  // Front matter
  const meta = design.meta;
  for (const k of FRONT_KEYS) if (!meta[k] || (Array.isArray(meta[k]) && !meta[k].length)) err(`design.md: front matter has no "${k}"`);
  if (meta.accent !== undefined && !ACCENTS[meta.accent]) err(`design.md: ${accentError(meta.accent, "accent")}`);
  if (meta.target && !TARGETS.includes(meta.target)) err(`design.md: target must be one of ${TARGETS.join(", ")}, got "${meta.target}"`);
  if (meta.tier && !TIERS.includes(meta.tier)) err(`design.md: tier must be one of ${TIERS.join(", ")}, got "${meta.tier}" (a humongous system is not reconstructed)`);
  if (meta.tier === "huge" && !(Array.isArray(meta.included) ? meta.included.length : meta.included)) err('design.md: a huge system needs "included: [<subsystem ids>]" in the front matter');
  if (meta.repo_url && !/^https:\/\/[^\s]+$/.test(meta.repo_url)) err(`design.md: repo_url must be an https URL, got "${meta.repo_url}"`);

  // Sections
  const heads = outline(design.body);
  const h1 = heads.filter((h) => h.level === 1);
  if (h1.length !== 1) err(`design.md: needs exactly one "# " title heading, found ${h1.length}`);
  const h2 = heads.filter((h) => h.level === 2);
  const byName = new Map(h2.map((h) => [h.text.trim().toLowerCase(), h]));
  const order = [];
  for (const name of DESIGN_SECTIONS) {
    const h = byName.get(name.toLowerCase());
    if (!h) {
      err(`design.md: no "## ${name}" section`);
      continue;
    }
    order.push(h.line);
    if (!hasContent(h.body)) warn(`design.md: "## ${name}" is empty; write "None." when nothing applies`);
  }
  if (order.some((l, i) => i && l < order[i - 1])) warn(`design.md: put the sections in this order: ${DESIGN_SECTIONS.join(", ")}`);
  const section = (name) => byName.get(name.toLowerCase())?.body ?? "";

  // Decisions
  const decisionsHead = byName.get("design decisions");
  const decisions = decisionsHead ? heads.filter((h) => h.level === 3 && h.line > decisionsHead.line && (!heads.find((x) => x.level <= 2 && x.line > decisionsHead.line) || h.line < heads.find((x) => x.level <= 2 && x.line > decisionsHead.line).line)) : [];
  const seenIds = new Set();
  for (const d of decisions) {
    const m = /^(D\d+):\s*\S/.exec(d.text);
    if (!m) {
      err(`design.md: decision heading "### ${d.text}" must be "### D<n>: <title>"`);
      continue;
    }
    if (seenIds.has(m[1])) err(`design.md: decision ${m[1]} is used twice`);
    seenIds.add(m[1]);
    stats.decisions++;
    const ev = /^\s*(?:[-*]\s*)?\**Evidence:?\**:?\s*\**\s*(evidenced|inferred|unknown)\b/im.exec(d.body);
    if (!ev) {
      err(`design.md: ${m[1]} has no "Evidence: evidenced | inferred | unknown" line`);
      continue;
    }
    const kind = ev[1].toLowerCase();
    stats.evidence[kind]++;
    if (kind === "evidenced" && !FILE_REF.test(d.body) && !OTHER_REF.test(d.body)) warn(`design.md: ${m[1]} says evidenced but cites no file:line, PR, commit or URL`);
    if (!/^\s*(?:[-*]\s*)?\**Why:?\**/im.test(d.body)) warn(`design.md: ${m[1]} has no "Why:" line`);
  }
  if (decisionsHead && !decisions.length) warn("design.md: no decisions under Design decisions; each choice that shaped the system is a D<n>");

  // Markers and questions
  const allText = [design.text, ...chunks.map((c) => c.text)].join("\n");
  for (const k of ["inferred", "unknown", "quirk"]) stats.markers[k] = count(allText, new RegExp(`\\[${k}\\]`, "gi"));
  stats.openQuestions = listItems(section("Open questions"));
  if ((stats.markers.unknown || stats.evidence.unknown) && !stats.openQuestions) warn("design.md: there are [unknown] facts but no Open questions; list each one as a question with a default");

  // Diagram
  if (!/```mermaid/.test(section("System overview"))) hint('design.md: "System overview" has no ```mermaid diagram');
  if (!/```mermaid/.test(section("Data model"))) hint('design.md: "Data model" has no ```mermaid erDiagram');

  // Chunks
  if (!chunks.length) err("no chunks: write at least one chunks/01-<slug>.md");
  for (const s of strays) err(`chunks/${s}: name chunk files NN-<kebab-slug>.md, for example 01-data-model.md`);
  const nums = chunks.map((c) => c.num);
  nums.forEach((n, i) => {
    if (n !== i + 1) err(`chunks: numbers must run 01, 02, … with no gap or repeat; found ${String(n).padStart(2, "0")} at position ${i + 1}`);
  });
  const known = new Set(nums);
  const plan = section("Build plan");
  const linked = new Set([...plan.matchAll(/\]\((?:\.\/)?chunks\/(\d{2})-[a-z0-9-]+\.md(?:#[^)]*)?\)/g)].map((m) => parseInt(m[1], 10)));
  for (const c of chunks) {
    const where = `chunks/${c.file}`;
    const { body } = frontMatter(c.text);
    const ch = outline(body);
    const title = ch.find((h) => h.level === 1);
    const tm = title && /^Chunk\s+(\d{2}):\s*\S/.exec(title.text);
    if (!tm) err(`${where}: the first heading must be "# Chunk ${String(c.num).padStart(2, "0")}: <title>"`);
    else if (parseInt(tm[1], 10) !== c.num) err(`${where}: the title says chunk ${tm[1]} but the file is chunk ${String(c.num).padStart(2, "0")}`);
    c.title = tm ? title.text.replace(/^Chunk\s+\d{2}:\s*/, "") : c.file;
    const secs = new Map(ch.filter((h) => h.level === 2).map((h) => [h.text.trim().toLowerCase(), h]));
    for (const name of CHUNK_SECTIONS) {
      const h = secs.get(name.toLowerCase());
      if (!h) err(`${where}: no "## ${name}" section`);
      else if (!hasContent(h.body)) warn(`${where}: "## ${name}" is empty`);
    }
    const deps = secs.get("depends on")?.body ?? "";
    const depNums = [...deps.matchAll(/\bchunks?\s+(\d{1,2})\b|\]\((?:\.\/)?(\d{2})-[a-z0-9-]+\.md/gi)].map((m) => parseInt(m[1] || m[2], 10));
    if (secs.has("depends on") && !depNums.length && !/\bnone\b/i.test(deps)) warn(`${where}: "Depends on" names no chunk; write "None." or "Chunk 01"`);
    for (const d of depNums) {
      if (!known.has(d)) err(`${where}: depends on chunk ${String(d).padStart(2, "0")}, which doesn't exist`);
      else if (d >= c.num) err(`${where}: depends on chunk ${String(d).padStart(2, "0")}; a chunk can depend only on earlier chunks`);
    }
    if (secs.has("acceptance") && !listItems(secs.get("acceptance").body)) warn(`${where}: "Acceptance" has no list of checks`);
    const est = estimateOf(secs.get("estimate")?.body ?? "");
    if (secs.has("estimate") && est == null) warn(`${where}: "Estimate" has no "~N lines"`);
    if (est != null) {
      stats.chunkEstimate += est;
      if (est > CHUNK_LINES_MAX) warn(`${where}: ~${est} lines is more than ${CHUNK_LINES_MAX}; split the chunk`);
    }
    if (!linked.has(c.num)) err(`design.md: "Build plan" doesn't link ${where}`);
  }
  for (const n of linked) if (!known.has(n)) err(`design.md: "Build plan" links chunk ${String(n).padStart(2, "0")}, which doesn't exist`);
  stats.estimate = estimateOf(section("Estimate"));
  if (byName.has("estimate") && stats.estimate == null) warn('design.md: "Estimate" has no "~N lines" total');
  if (stats.estimate && stats.chunkEstimate && Math.abs(stats.estimate - stats.chunkEstimate) > 0.2 * stats.estimate) {
    hint(`design.md: the Estimate total (~${stats.estimate} lines) and the sum of the chunk estimates (~${stats.chunkEstimate}) differ by more than 20%`);
  }
  if (chunks.length === 1 && stats.estimate > CHUNK_LINES_MAX) warn(`one chunk for ~${stats.estimate} lines: split the build plan into chunks of at most ${CHUNK_LINES_MAX} lines`);

  // Links between the documents
  const docAnchors = { design: anchors(heads) };
  for (const c of chunks) docAnchors[c.num] = anchors(outline(frontMatter(c.text).body));
  const checkLinks = (where, text, self) => {
    for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      const href = m[1];
      if (/^[a-z]+:/i.test(href)) continue;
      let doc;
      let frag;
      let r;
      if (href.startsWith("#")) [doc, frag] = [self, href.slice(1)];
      else if ((r = /^(?:\.\.\/|\.\/)?design\.md(?:#(.*))?$/.exec(href))) [doc, frag] = ["design", r[1]];
      else if ((r = /^(?:\.\/)?(?:chunks\/)?(\d{2})-[a-z0-9-]+\.md(?:#(.*))?$/.exec(href))) [doc, frag] = [parseInt(r[1], 10), r[2]];
      else continue;
      if (!(doc in docAnchors)) continue; // missing chunks are reported above
      if (frag && !docAnchors[doc].has(decodeURIComponent(frag))) warn(`${where}: link ${href} points at a heading that doesn't exist`);
    }
  };
  checkLinks("design.md", design.body, "design");
  for (const c of chunks) checkLinks(`chunks/${c.file}`, c.text, c.num);

  // Secrets
  const docs = [["design.md", design.text], ...chunks.map((c) => [`chunks/${c.file}`, c.text])];
  for (const [where, text] of docs) {
    text.split("\n").forEach((line, i) => {
      for (const [re, what] of SECRET_PATTERNS) if (re.test(line)) warn(`${where}:${i + 1}: looks like ${what}; remove the value`);
    });
  }

  return { errors, warnings, hints, stats };
}

export function report({ errors, warnings, hints = [] }, out = console) {
  for (const e of errors) out.error(`error: ${e}`);
  for (const w of warnings) out.error(`warning: ${w}`);
  for (const h of hints) out.error(`hint: ${h}`);
}

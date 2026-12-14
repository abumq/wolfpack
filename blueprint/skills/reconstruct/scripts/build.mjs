#!/usr/bin/env node
// Usage: node build.mjs <design-dir> [--out <file.html>] [--color <name>] [--no-strict]
//
// Checks design.md and chunks/*.md in <design-dir>, then writes one
// self-contained index.html next to them (or to --out): no external fonts or
// styles. Mermaid fences become <pre class="mermaid">. An artifact viewer draws
// them with its own script; anywhere else the page loads Mermaid from jsDelivr,
// pinned to one version and checked against its hash, and shows the source
// when it can't.
//
// --color picks the accent: green (the default) or another name in unfold's lib/accent.mjs. It
// wins over "accent:" in design.md's front matter.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkDesign, readDesignDir, report } from "./lib/check.mjs";
import { esc, frontMatter, inline, markdown } from "./lib/markdown.mjs";
import { ACCENT_NAMES, parseColorArg, pickAccent, withAccent } from "../../unfold/scripts/lib/accent.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const usage = `usage: node build.mjs <design-dir> [--out <file.html>] [--color ${ACCENT_NAMES.join("|")}] [--no-strict]`;
let args, colorFlag;
try {
  ({ rest: args, color: colorFlag } = parseColorArg(process.argv.slice(2)));
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(2);
}
// Warnings fail by default; --no-strict lets them pass (--strict is still accepted).
const strict = !args.includes("--no-strict");
const outIdx = args.indexOf("--out");
const outArg = outIdx >= 0 ? args[outIdx + 1] : undefined;
const [dirArg] = args.filter((a, i) => !a.startsWith("--") && (outIdx < 0 || i !== outIdx + 1));
if (!dirArg) {
  console.error(usage);
  process.exit(2);
}

let input;
try {
  input = readDesignDir(resolve(dirArg));
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
const result = checkDesign(input);
report(result);
if (result.errors.length || (strict && result.warnings.length)) {
  console.error("not built: fix the errors and warnings above (--no-strict lets warnings through)");
  process.exit(1);
}

const { design, chunks } = input;
const meta = design.meta;
const pad = (n) => String(n).padStart(2, "0");
const chunkId = (n) => `c${pad(n)}`;

// Links between the Markdown files become links inside the one page.
function linker(self) {
  const selfPrefix = self === "design" ? "d-" : `${chunkId(self)}-`;
  return (href) => {
    let r;
    if (href.startsWith("#")) return `#${selfPrefix}${href.slice(1)}`;
    if ((r = /^(?:\.\.\/|\.\/)?design\.md(?:#(.*))?$/.exec(href))) return r[1] ? `#d-${r[1]}` : "#top";
    if ((r = /^(?:\.\/)?(?:chunks\/)?(\d{2})-[a-z0-9-]+\.md(?:#(.*))?$/.exec(href))) {
      const n = parseInt(r[1], 10);
      return r[2] ? `#${chunkId(n)}-${r[2]}` : `#${chunkId(n)}`;
    }
    return href;
  };
}

// `path/to/file.go:12` in a code span links to the repository at the commit.
const repoUrl = typeof meta.repo_url === "string" && /^https:\/\/[^\s"<>]+$/.test(meta.repo_url) ? meta.repo_url.replace(/\/+$/, "") : null;
function coder(c) {
  if (!repoUrl) return null;
  const m = /^((?:[\w.-]+\/)+[\w.-]+\.\w+)(?::(\d+)(?:-(\d+))?)?$/.exec(c);
  if (!m) return null;
  const ref = encodeURIComponent(meta.commit || "HEAD");
  const anchor = m[2] ? `#L${m[2]}${m[3] ? `-L${m[3]}` : ""}` : "";
  return `<a href="${esc(`${repoUrl}/blob/${ref}/${m[1]}${anchor}`)}" rel="noopener noreferrer" target="_blank"><code>${esc(c)}</code></a>`;
}

const ids = new Set(["top"]);
const toc = { design: [], chunks: [] };

const designHtml = markdown(design.body, {
  idPrefix: "d-",
  ids,
  link: linker("design"),
  code: coder,
  onHeading: (h) => {
    if (h.level === 2 || h.level === 3) toc.design.push(h);
  },
});

const chunkHtml = chunks.map((c) => {
  const { body } = frontMatter(c.text);
  const id = chunkId(c.num);
  ids.add(id);
  let title = c.title || c.file;
  const html = markdown(body, {
    idPrefix: `${id}-`,
    ids,
    link: linker(c.num),
    code: coder,
    onHeading: (h) => {
      if (h.level === 1) title = h.text;
    },
  });
  toc.chunks.push({ id, html: inline(title.replace(/^Chunk\s+(\d{2}):\s*/, "$1 · "), {}) });
  return `<section class="part chunk" id="${id}" aria-label="${esc(title)}"><p class="part-label">chunks/${esc(c.file)}</p>\n${html}\n</section>`;
});

const tocHtml = [
  `<div class="group">Design</div><ul>`,
  ...toc.design.map((h) => `<li class="l${h.level}"><a href="#${esc(h.id)}">${h.html}</a></li>`),
  `</ul>`,
  chunks.length ? `<div class="group">Build plan · ${chunks.length} chunk${chunks.length === 1 ? "" : "s"}</div><ul>` : "",
  ...toc.chunks.map((c) => `<li class="l2"><a href="#${c.id}">${c.html}</a></li>`),
  chunks.length ? `</ul>` : "",
].join("\n");

// Header
const s = result.stats;
const list = (v) => (Array.isArray(v) ? v : v ? String(v).split(",").map((x) => x.trim()).filter(Boolean) : []);
const n = (x) => Number(x).toLocaleString("en-US");
const chips = [
  `<span class="chip info">${esc(meta.tier === "huge" ? "Huge system, part of it" : "Whole system")}</span>`,
  `<span class="chip">${esc(meta.target === "portable" ? "Target: any stack (platform as contracts)" : "Target: the same stack")}</span>`,
  `<span class="chip">${s.chunks} chunk${s.chunks === 1 ? "" : "s"}${s.estimate ? ` · ~${n(s.estimate)} lines` : ""}</span>`,
  `<span class="chip">${s.decisions} decision${s.decisions === 1 ? "" : "s"}: ${s.evidence.evidenced} evidenced, ${s.evidence.inferred} inferred, ${s.evidence.unknown} unknown</span>`,
];
if (list(meta.included).length) chips.push(`<span class="chip">Included: ${esc(list(meta.included).join(", "))}</span>`);
if (list(meta.excluded).length) chips.push(`<span class="chip">Excluded: ${esc(list(meta.excluded).join(", "))}</span>`);
if (s.markers.inferred) chips.push(`<span class="chip warn">${s.markers.inferred} inferred</span>`);
if (s.markers.unknown) chips.push(`<span class="chip crit">${s.markers.unknown} unknown</span>`);
if (s.openQuestions) chips.push(`<span class="chip warn">${s.openQuestions} open question${s.openQuestions === 1 ? "" : "s"}</span>`);

const h1 = /^#\s+(.+)$/m.exec(design.body);
const heading = h1 ? h1[1].trim() : meta.title;
const summary = /^##\s+Summary\s*\n+([\s\S]*?)(?:\n\s*\n|\n#)/m.exec(design.body);
const lede = meta.lede || (summary ? summary[1].replace(/\n/g, " ").trim() : "");
const eyebrow = [meta.subject, meta.commit && `commit ${meta.commit}`, meta.date].filter(Boolean).join(" · ");

const template = readFileSync(join(here, "..", "assets", "template.html"), "utf8");
const accent = pickAccent(colorFlag, meta.accent);
const page = withAccent(template
  .replace("__TITLE__", () => esc(meta.title || heading))
  .replace("__EYEBROW__", () => esc(eyebrow))
  .replace("__HEADING__", () => inline(heading))
  .replace("__LEDE__", () => (lede ? `<p class="lede">${inline(lede)}</p>` : ""))
  .replace("__CHIPS__", () => chips.join(""))
  .replace("__TOC__", () => tocHtml)
  .replace("__BODY__", () => `<section class="part" id="top" aria-label="Design">\n${designHtml}\n</section>\n${chunkHtml.join("\n")}`), accent);

const out = resolve(outArg ?? join(input.dir, "index.html"));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, page);
console.error(`built ${out} (${Math.round(page.length / 1024)} KB, accent ${accent}): ${s.chunks} chunks, ${s.decisions} decisions, ${s.markers.inferred} inferred, ${s.markers.unknown} unknown`);

#!/usr/bin/env node
// Usage: node build.mjs <dir> [--out <page.html>] [--color <name>] [--no-strict]
//
// <dir> holds current.json (required), after.json and change.json. Validates
// both blueprints with unfold's checker, compares them, and writes one
// self-contained page with unfold's renderer plus a Current / After /
// After + marks control.
//
//   no after.json          the page is a plain guide; the control is hidden.
//   after == current       the control shows, disabled, with a tooltip.
//   otherwise              three views; ?view=after|marked picks one.
//
// --color picks the accent: green (the default) or another name in unfold's lib/accent.mjs. It
// wins over "accent" in current.json.

import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ASSETS, checkBlueprint, embedAnimations, loadAnimations, readBlueprint, report } from "../../unfold/scripts/lib/check.mjs";
import { diffBlueprints, counts } from "./lib/diff.mjs";
import { buildMarked } from "./lib/mark.mjs";
import { checkChange, checkPair } from "./lib/pair.mjs";
import { ACCENT_NAMES, parseColorArg, pickAccent, withAccent } from "../../unfold/scripts/lib/accent.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const OWN_ASSETS = join(here, "..", "assets");

const usage = `usage: node build.mjs <dir> [--out <page.html>] [--color ${ACCENT_NAMES.join("|")}] [--no-strict]`;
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
const dirArg = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--out");
if (!dirArg) {
  console.error(usage);
  process.exit(2);
}
const dir = resolve(dirArg);
const paths = { current: join(dir, "current.json"), after: join(dir, "after.json"), change: join(dir, "change.json") };

function load(p, optional) {
  if (optional && !existsSync(p)) return null;
  try {
    return readBlueprint(p);
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}

const current = load(paths.current, false);
const after = load(paths.after, true);
const change = load(paths.change, true) || {};

let failed = false;
function check(label, blueprint) {
  console.error(`— ${label}`);
  const r = checkBlueprint(blueprint);
  // Animation files sit next to the blueprints, in <dir>.
  const anims = loadAnimations(blueprint, dir);
  r.errors.push(...anims.errors);
  r.warnings.push(...anims.warnings);
  report(r);
  if (r.errors.length || (strict && r.warnings.length)) failed = true;
  r.animations = anims.html;
  return r;
}
const currentCheck = check("current.json", current);
let afterCheck = null;
let diff = null, marked = null;
if (after) {
  afterCheck = check("after.json", after);
  console.error("— change.json and the comparison");
  const extra = { errors: [...checkChange(change)], warnings: [], hints: [] };
  if (!failed) {
    diff = diffBlueprints(current, after);
    extra.warnings.push(...checkPair(current, after, diff));
    if (!diff.empty) {
      marked = buildMarked(current, after, diff, change);
      extra.warnings.push(...marked.warnings);
      const r = checkBlueprint(marked.blueprint);
      r.errors.forEach((m) => extra.errors.push(`marked view: ${m}`));
      r.warnings.filter((w) => w.startsWith("layout:")).forEach((m) => extra.warnings.push(`marked view: ${m}`));
    }
  }
  report(extra);
  if (extra.errors.length || (strict && extra.warnings.length)) failed = true;
}
if (failed) {
  console.error("not built: fix the errors and warnings above (--no-strict lets warnings through)");
  process.exit(1);
}

const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// JSON inside <script> must not contain "</script" or "<!--"; escaping every "<" covers both.
const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const template = readFileSync(join(ASSETS, "template.html"), "utf8");
const layoutJs = readFileSync(join(ASSETS, "layout.js"), "utf8");

const accent = pickAccent(colorFlag, current.accent);
let html = withAccent(template
  .replace("__TITLE__", () => escHtml(current.title))
  .replace("__BLUEPRINT_JSON__", () => json(embedAnimations(current, currentCheck.animations)))
  .replace("__LAYOUT_JS__", () => layoutJs), accent);

if (after) {
  const flowOrder = (m) => {
    const ids = [];
    if (m.overview !== false) ids.push(null);
    (m.flows || []).forEach((f) => { if (f && f.steps && f.steps.length) ids.push(f.id); });
    return ids;
  };
  const meta = {
    same: diff.empty,
    sameText: `No difference: ${change.label || "this change"} doesn't change ${current.title || "this system"}.`,
    views: diff.empty ? ["current"] : ["current", "after", "marked"],
    base: change.base,
    change: { label: change.label, title: change.title, url: change.url },
    marks: marked ? marked.marks : null,
    flowOrder: marked ? flowOrder(marked.blueprint) : [],
    counts: counts(diff),
  };
  const blocks = [
    `<script id="bp-preview-meta" type="application/json">${json(meta)}</script>`,
    diff.empty ? "" : `<script id="bp-blueprint-after" type="application/json">${json(embedAnimations(after, afterCheck.animations))}</script>`,
    diff.empty ? "" : `<script id="bp-blueprint-marked" type="application/json">${json(embedAnimations(marked.blueprint, afterCheck.animations))}</script>`,
    `<script>\n${readFileSync(join(OWN_ASSETS, "overlay.pre.js"), "utf8")}</script>`,
  ].join("\n");
  const tag = '<script id="blueprint-data" type="application/json">';
  const at = html.indexOf(tag);
  const end = at < 0 ? -1 : html.indexOf("</script>", at);
  if (end < 0 || !html.includes("</head>") || !html.includes("</body>")) {
    console.error("error: unfold's page template has changed: #blueprint-data, </head> or </body> not found. Update the preview overlay.");
    process.exit(1);
  }
  const cut = end + "</script>".length;
  html = html.slice(0, cut) + "\n" + blocks + html.slice(cut);
  html = html.replace("</head>", () => `<style>\n${readFileSync(join(OWN_ASSETS, "overlay.css"), "utf8")}</style>\n</head>`);
  const bodyAt = html.lastIndexOf("</body>");
  html = html.slice(0, bodyAt) + `<script>\n${readFileSync(join(OWN_ASSETS, "overlay.post.js"), "utf8")}</script>\n` + html.slice(bodyAt);
  const c = meta.counts;
  console.error(diff.empty ? "no difference: the view control is disabled" : `difference: ${c.added} added, ${c.changed} changed, ${c.removed} removed`);
  const an = diff.animations;
  if (an.added.length || an.removed.length || an.changed.length) console.error(`animations: ${an.added.length} added, ${an.changed.length} changed, ${an.removed.length} removed`);
}

const out = resolve(outArg ?? join(dir, "index.html"));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.error(`built ${out} (${Math.round(html.length / 1024)} KB, accent ${accent})`);

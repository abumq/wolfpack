#!/usr/bin/env node
// Usage: node build.mjs <blueprint.json> [<out.html>] [--color <name>] [--no-strict]
// Without <out.html>, writes index.html next to the blueprint.
// Validates the blueprint, then writes one self-contained HTML file: no network
// requests, no external fonts or scripts.
//
// A guide split into modules (an overview blueprint with "modules", and
// modules/<id>/blueprint.json for each) builds as a whole, from the overview blueprint
// or from any module blueprint: one index.html beside each blueprint, with a sidebar
// that links them. Its pages always go beside their blueprints.
//
// --color picks the accent: green (the default) or another name in lib/accent.mjs. It
// wins over "accent" in the blueprint (for a guide split into modules, the
// overview blueprint's).

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ASSETS, checkBlueprint, embedAnimations, loadAnimations, readBlueprint, report } from "./lib/check.mjs";
import { checkSet, findRoot, loadSet, navFor, pagesOf } from "./lib/set.mjs";
import { ACCENT_NAMES, parseColorArg, pickAccent, withAccent } from "./lib/accent.mjs";

const usage = `usage: node build.mjs <blueprint.json> [<out.html>] [--color ${ACCENT_NAMES.join("|")}] [--no-strict]`;
let args, colorFlag;
try {
  ({ rest: args, color: colorFlag } = parseColorArg(process.argv.slice(2)));
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(2);
}
// Warnings fail by default; --no-strict lets them pass (--strict is still accepted).
const strict = !args.includes("--no-strict");
const [blueprintPath, outArg] = args.filter((a) => !a.startsWith("--"));
if (!blueprintPath) {
  console.error(usage);
  process.exit(2);
}

const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const layoutJs = readFileSync(join(ASSETS, "layout.js"), "utf8");
const template = readFileSync(join(ASSETS, "template.html"), "utf8");

function render(blueprint, out, accent) {
  // JSON inside <script> must not contain "</script" or "<!--"; escaping every "<" covers both.
  const json = JSON.stringify(blueprint).replace(/</g, "\\u003c");
  const html = withAccent(template
    .replace("__TITLE__", () => escHtml(blueprint.title))
    .replace("__BLUEPRINT_JSON__", () => json)
    .replace("__LAYOUT_JS__", () => layoutJs), accent);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  return html.length;
}

const fail = () => {
  console.error("not built: fix the errors and warnings above (--no-strict lets warnings through)");
  process.exit(1);
};

let rootPath;
try {
  rootPath = findRoot(blueprintPath);
} catch {
  rootPath = null;
}

if (rootPath) {
  let set;
  try {
    set = loadSet(rootPath);
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
  if (outArg && resolve(outArg) !== join(set.dir, "index.html")) {
    console.error(`error: a guide split into modules builds beside its blueprints; leave out <out.html>, or copy the whole folder ${set.dir}`);
    process.exit(2);
  }
  const result = checkSet(set);
  report(result);
  if (result.errors.length || (strict && result.warnings.length)) fail();
  const pages = pagesOf(set);
  const accent = pickAccent(colorFlag, set.root.blueprint.accent);
  let total = 0;
  for (const { page, file } of pages) {
    const anims = loadAnimations(page.blueprint, dirname(page.path));
    total += render({ ...embedAnimations(page.blueprint, anims.html), nav: navFor(set, page, file) }, file, accent);
  }
  console.error(`built ${pages.length} pages (${Math.round(total / 1024)} KB): ${pages[0].file} and modules/<id>/index.html for ${set.modules.map((m) => m.id).join(", ")}; accent ${accent}`);
  process.exit(0);
}

let blueprint;
try {
  blueprint = readBlueprint(blueprintPath);
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
const result = checkBlueprint(blueprint);
const anims = loadAnimations(blueprint, dirname(blueprintPath));
result.errors.push(...anims.errors);
result.warnings.push(...anims.warnings);
report(result);
if (result.errors.length || (strict && result.warnings.length)) fail();

const out = resolve(outArg ?? join(dirname(blueprintPath), "index.html"));
const accent = pickAccent(colorFlag, blueprint.accent);
const size = render(embedAnimations(blueprint, anims.html), out, accent);
console.error(`built ${out} (${Math.round(size / 1024)} KB, accent ${accent})`);

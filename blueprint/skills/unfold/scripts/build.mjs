#!/usr/bin/env node
// Usage: node build.mjs <model.json> [<out.html>] [--strict]
// Without <out.html>, writes index.html next to the model.
// Validates the model, then writes one self-contained HTML file: no network
// requests, no external fonts or scripts.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ASSETS, checkModel, loadAnimations, readModel, report } from "./lib/check.mjs";

const args = process.argv.slice(2);
const strict = args.includes("--strict");
const [modelPath, outArg] = args.filter((a) => !a.startsWith("--"));
if (!modelPath) {
  console.error("usage: node build.mjs <model.json> [<out.html>] [--strict]");
  process.exit(2);
}

let model;
try {
  model = readModel(modelPath);
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
const result = checkModel(model);
const anims = loadAnimations(model, dirname(modelPath));
result.errors.push(...anims.errors);
result.warnings.push(...anims.warnings);
report(result);
if (result.errors.length || (strict && result.warnings.length)) {
  console.error("not built: fix the errors above");
  process.exit(1);
}

const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// JSON inside <script> must not contain "</script" or "<!--"; escaping every "<" covers both.
// An animation runs in a sandboxed frame; this policy also stops it from reaching the network.
const ANIM_CSP = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:">`;
const withCsp = (h) => (/<head(?:\s[^>]*)?>/i.test(h) ? h.replace(/<head(?:\s[^>]*)?>/i, (m) => m + ANIM_CSP) : ANIM_CSP + h);
const embedded = Array.isArray(model.animations)
  ? { ...model, animations: model.animations.map((a) => ({ ...a, html: withCsp(anims.html.get(a.id) ?? "") })) }
  : model;
const json = JSON.stringify(embedded).replace(/</g, "\\u003c");
const layoutJs = readFileSync(join(ASSETS, "layout.js"), "utf8");
const template = readFileSync(join(ASSETS, "template.html"), "utf8");

const html = template
  .replace("__TITLE__", () => escHtml(model.title))
  .replace("__MODEL_JSON__", () => json)
  .replace("__LAYOUT_JS__", () => layoutJs);

const out = resolve(outArg ?? join(dirname(modelPath), "index.html"));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.error(`built ${out} (${Math.round(html.length / 1024)} KB)`);

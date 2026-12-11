#!/usr/bin/env node
// Usage: node validate.mjs <design-dir> [--no-strict]
// Checks design.md and chunks/*.md without building the page.

import { resolve } from "node:path";
import { checkDesign, readDesignDir, report } from "./lib/check.mjs";

const args = process.argv.slice(2);
// Warnings fail by default; --no-strict lets them pass (--strict is still accepted).
const strict = !args.includes("--no-strict");
const [dir] = args.filter((a) => !a.startsWith("--"));
if (!dir) {
  console.error("usage: node validate.mjs <design-dir> [--no-strict]");
  process.exit(2);
}
let result;
try {
  result = checkDesign(readDesignDir(resolve(dir)));
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
report(result);
const s = result.stats;
console.error(`${result.errors.length} errors, ${result.warnings.length} warnings, ${result.hints.length} hints · ${s.chunks} chunks, ${s.decisions} decisions, ${s.markers.inferred} inferred, ${s.markers.unknown} unknown`);
process.exit(result.errors.length || (strict && result.warnings.length) ? 1 : 0);

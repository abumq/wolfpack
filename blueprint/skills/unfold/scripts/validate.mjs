#!/usr/bin/env node
// Usage: node validate.mjs <model.json> [--strict]
// Exits 1 on errors, or on warnings with --strict.

import { dirname } from "node:path";
import { checkModel, loadAnimations, readModel, report } from "./lib/check.mjs";

const args = process.argv.slice(2);
const strict = args.includes("--strict");
const file = args.find((a) => !a.startsWith("--"));
if (!file) {
  console.error("usage: node validate.mjs <model.json> [--strict]");
  process.exit(2);
}

let model;
try {
  model = readModel(file);
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
const result = checkModel(model);
const anims = loadAnimations(model, dirname(file));
result.errors.push(...anims.errors);
result.warnings.push(...anims.warnings);
report(result);
if (result.layout) console.error(`canvas ${Math.round(result.layout.width)} x ${Math.round(result.layout.height)}, ${result.layout.cols} cols x ${result.layout.rows} rows`);
process.exit(result.errors.length || (strict && result.warnings.length) ? 1 : 0);

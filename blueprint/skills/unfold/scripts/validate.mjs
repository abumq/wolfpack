#!/usr/bin/env node
// Usage: node validate.mjs <blueprint.json> [--no-strict]
// Exits 1 on errors, or on warnings unless --no-strict.
// For a guide split into modules, checks the overview and every module.

import { dirname } from "node:path";
import { checkBlueprint, loadAnimations, readBlueprint, report } from "./lib/check.mjs";
import { checkSet, findRoot, loadSet } from "./lib/set.mjs";

const args = process.argv.slice(2);
// Warnings fail by default; --no-strict lets them pass (--strict is still accepted).
const strict = !args.includes("--no-strict");
const file = args.find((a) => !a.startsWith("--"));
if (!file) {
  console.error("usage: node validate.mjs <blueprint.json> [--no-strict]");
  process.exit(2);
}

const done = (r) => process.exit(r.errors.length || (strict && r.warnings.length) ? 1 : 0);

let rootPath = null;
try {
  rootPath = findRoot(file);
} catch {
  /* not part of a set */
}
if (rootPath) {
  let set;
  try {
    set = loadSet(rootPath);
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
  const result = checkSet(set);
  report(result);
  console.error(`${1 + set.modules.length} blueprints: the overview and ${set.modules.map((m) => m.id).join(", ")}`);
  done(result);
}

let blueprint;
try {
  blueprint = readBlueprint(file);
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
const result = checkBlueprint(blueprint);
const anims = loadAnimations(blueprint, dirname(file));
result.errors.push(...anims.errors);
result.warnings.push(...anims.warnings);
report(result);
if (result.layout) console.error(`canvas ${Math.round(result.layout.width)} x ${Math.round(result.layout.height)}, ${result.layout.cols} cols x ${result.layout.rows} rows`);
done(result);

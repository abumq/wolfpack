#!/usr/bin/env node
// Usage: node check.mjs <research.md> [--no-strict]
// Checks a research dossier before unfold turns it into a blueprint.
// Exits 1 on errors, or on warnings unless --no-strict.

import { checkDossier, readDossier, report } from "./lib/dossier.mjs";

const args = process.argv.slice(2);
// Warnings fail by default; --no-strict lets them pass (--strict is still accepted).
const strict = !args.includes("--no-strict");
const file = args.find((a) => !a.startsWith("--"));
if (!file) {
  console.error("usage: node check.mjs <research.md> [--no-strict]");
  process.exit(2);
}
let result;
try {
  result = checkDossier(readDossier(file));
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exit(1);
}
report(result);
const s = result.stats;
console.error(`${result.errors.length} error(s), ${result.warnings.length} warning(s), ${result.hints.length} hint(s) · ${s.sources} sources (${s.primary} primary), ${s.verified} verified, ${s.inferred} inferred, ${s.gaps} gaps, ${s.flows} flows, ${s.conflicts} conflicts`);
process.exit(result.errors.length || (strict && result.warnings.length) ? 1 : 0);

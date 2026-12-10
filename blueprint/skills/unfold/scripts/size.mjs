#!/usr/bin/env node
// Usage: node size.mjs <path> [<path> ...]
//
// Run from inside the user's repository. Counts the non-blank lines of
// hand-written source under the subject's repo-relative paths (tests,
// generated and vendored files apart), and says how to lay the guide out.
// Prints { layout, lines, files, testLines, byLanguage, largest, message }:
//   layout "single"   one page explains the subject.
//   layout "modules"  split the guide into modules: an overview page and one
//                     page per module. largest lists the biggest folders, a
//                     starting point for the module list.
//   coarse: true      so big that even each module page stays high level:
//                     offer the user a narrower subject first.
//
// The reconstruct skill counts the same way, with the same thresholds.
// Exit codes: 0 done, 1 errors, 2 usage.

import { largestFolders, listFiles, measureFiles, repoRoot } from "./lib/count.mjs";
import { MODULES_MAX, MODULES_MIN } from "./lib/check.mjs";

// Up to this many source lines, one page explains the subject.
const SINGLE_MAX = 60_000;
// Above this, even each module page stays high level.
const COARSE_MIN = 600_000;

const paths = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!paths.length) {
  console.error("usage: node size.mjs <path> [<path> ...]   (repo-relative, for example services/billing)");
  process.exit(2);
}

const root = repoRoot();
const files = listFiles(root, paths);
const m = measureFiles(root, files);
const k = (n) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : String(n));
if (m.files === 0) {
  console.error(`error: no source files under ${paths.join(", ")} (from ${root}); check the paths`);
  process.exit(1);
}

const out = { lines: m.lines, files: m.files, testLines: m.testLines, byLanguage: m.byLanguage };
if (m.lines <= SINGLE_MAX) {
  console.log(JSON.stringify({ layout: "single", ...out, message: `${k(m.lines)} source lines: one page explains it.` }, null, 2));
  process.exit(0);
}
const coarse = m.lines > COARSE_MIN;
console.log(JSON.stringify({
  layout: "modules",
  coarse,
  ...out,
  modulesMin: MODULES_MIN,
  modulesMax: MODULES_MAX,
  largest: largestFolders(root, paths, files, 20),
  message: `${k(m.lines)} source lines, more than ${k(SINGLE_MAX)}: split the guide into ${MODULES_MIN} to ${MODULES_MAX} modules.`
    + (coarse ? ` Over ${k(COARSE_MIN)}, even each module page stays high level: offer the user a narrower subject first.` : ""),
}, null, 2));

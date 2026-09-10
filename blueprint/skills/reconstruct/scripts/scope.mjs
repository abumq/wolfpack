#!/usr/bin/env node
// Usage:
//   node scope.mjs measure <scope.json>
//   node scope.mjs select  <scope.json> [--include a,b] [--exclude c] [--all]
//
// Run from inside the user's repository. Paths in scope.json are relative to
// the repository root.
//
// measure  Counts the source lines of the subject (scope.json "paths") and of
//          each subsystem, decides the tier, sets the default selection, and
//          writes the results back into scope.json. Prints { tier, action, … }:
//            action "design-all"          small: one design covers everything.
//            action "list-subsystems"     huge, no subsystems yet: add them.
//            action "choose-subsystems"   huge: ask the user (questions lists
//                                         the groups of at most 4).
//            action "push-back"           humongous, or too many subsystems:
//                                         tell the user to limit the scope.
// select   Applies the user's choice, checks that at least one subsystem is
//          selected and that the selection fits the budget, and writes it.
//
// Exit codes: 0 done, 1 errors, 2 usage, 3 push back (too big).

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  LIMITS, applySelection, checkSubsystems, defaultSelection, largestFolders, listFiles, measureFiles, questionGroups, repoRoot, tierFor,
} from "./lib/scope.mjs";

const args = process.argv.slice(2);
const VALUED = ["--include", "--exclude"];
const flag = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? undefined : args[i + 1];
};
const [cmd, file] = args.filter((a, i) => !a.startsWith("--") && !VALUED.includes(args[i - 1]));
if (!["measure", "select"].includes(cmd) || !file) {
  console.error("usage: node scope.mjs measure <scope.json>\n       node scope.mjs select <scope.json> [--include a,b] [--exclude c] [--all]");
  process.exit(2);
}

const path = resolve(file);
let scope;
try {
  scope = JSON.parse(readFileSync(path, "utf8"));
} catch (e) {
  console.error(`error: can't read ${file}: ${e.message}`);
  process.exit(1);
}
if (!Array.isArray(scope.paths) || !scope.paths.length) {
  console.error('error: scope.json needs "paths": the repo-relative folders or files of the subject, for example ["services/billing"]');
  process.exit(1);
}

const root = repoRoot();
const k = (n) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : String(n));
const save = () => writeFileSync(path, JSON.stringify(scope, null, 2) + "\n");
const print = (o) => console.log(JSON.stringify(o, null, 2));

function measureSubsystem(s) {
  const files = listFiles(root, s.paths);
  const m = measureFiles(root, files);
  return { files: m.files, lines: m.lines, testLines: m.testLines };
}

function unionLines(ids) {
  const paths = scope.subsystems.filter((s) => ids.includes(s.id)).flatMap((s) => s.paths);
  const files = [...new Set(listFiles(root, paths))];
  return measureFiles(root, files).lines;
}

if (cmd === "measure") {
  let commit = null;
  try {
    commit = execFileSync("git", ["-C", root, "rev-parse", "--short", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    /* not a git repository */
  }
  const subjectFiles = listFiles(root, scope.paths);
  const m = measureFiles(root, subjectFiles);
  const tier = tierFor(m.lines);
  scope.root = root;
  scope.commit = commit;
  scope.measured = { ...m, limits: LIMITS };
  scope.tier = tier;
  const out = { tier, lines: m.lines, files: m.files, testLines: m.testLines, byLanguage: m.byLanguage };

  if (m.files === 0) {
    print({ ...out, action: "error", message: `no source files under ${scope.paths.join(", ")} (from ${root}); check the paths` });
    process.exit(1);
  }

  if (tier === "humongous") {
    save();
    print({ ...out, action: "push-back", largest: largestFolders(root, scope.paths, subjectFiles), message: `${k(m.lines)} source lines is more than ${k(LIMITS.humongousMin)}: too big to reconstruct. Ask the user to limit the scope to one product area or service (at most ${k(LIMITS.selectionMax)} lines), and offer the top folders by size as starting points.` });
    process.exit(3);
  }

  if (tier === "small") {
    scope.selected = (scope.subsystems || []).map((s) => s.id);
    save();
    print({ ...out, action: "design-all", message: `${k(m.lines)} source lines: one design covers the whole system; no selection needed.` });
    process.exit(0);
  }

  // huge
  if (!scope.subsystems?.length) {
    save();
    print({ ...out, action: "list-subsystems", message: `${k(m.lines)} source lines: huge. Add "subsystems" to scope.json (between ${LIMITS.subsystemsMin} and ${LIMITS.subsystemsMax} big parts, each { id, title, summary, paths }), then run measure again.` });
    process.exit(0);
  }
  const { errors, pushBack } = checkSubsystems(scope.subsystems);
  if (errors.length) {
    for (const e of errors) console.error(`error: ${e}`);
    process.exit(1);
  }
  if (pushBack) {
    save();
    print({ ...out, action: "push-back", message: pushBack });
    process.exit(3);
  }
  for (const s of scope.subsystems) s.measure = measureSubsystem(s);
  const def = defaultSelection(scope.subsystems);
  if (!Array.isArray(scope.selected) || !scope.selected.every((id) => scope.subsystems.some((s) => s.id === id))) scope.selected = def;
  save();
  print({
    ...out,
    action: "choose-subsystems",
    mustChoose: def.length === 0,
    defaultSelected: def,
    selectionMax: LIMITS.selectionMax,
    subsystems: scope.subsystems.map((s) => ({ id: s.id, title: s.title, summary: s.summary, lines: s.measure.lines, selected: def.includes(s.id) })),
    questions: questionGroups(scope.subsystems),
    message: def.length
      ? `${scope.subsystems.length} subsystems: all start selected. Show them and let the user untick any.`
      : `${scope.subsystems.length} subsystems: none start selected. The user must select at least one.`,
  });
  process.exit(0);
}

// select
if (scope.tier !== "huge" || !scope.subsystems?.length) {
  console.error(`error: select is for a huge system with subsystems; run measure first (tier: ${scope.tier ?? "not measured"})`);
  process.exit(1);
}
const { selected, errors } = applySelection(scope.subsystems, { include: flag("--include"), exclude: flag("--exclude"), all: args.includes("--all") });
if (errors.length) {
  for (const e of errors) console.error(`error: ${e}`);
  process.exit(1);
}
const lines = unionLines(selected);
if (lines > LIMITS.selectionMax) {
  print({ action: "push-back", selected, lines, message: `the selection has ${k(lines)} source lines, more than ${k(LIMITS.selectionMax)}: ask the user to select fewer subsystems` });
  process.exit(3);
}
scope.selected = selected;
scope.selectedLines = lines;
scope.excluded = scope.subsystems.map((s) => s.id).filter((id) => !selected.includes(id));
save();
print({ action: "selected", selected, excluded: scope.excluded, lines });

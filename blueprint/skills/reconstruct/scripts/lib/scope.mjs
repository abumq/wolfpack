// Sizes a system and its subsystems, decides the size tier, and checks the
// subsystem selection. No dependencies beyond Node 18.
//
// Size is counted in non-blank lines of hand-written source. Tests are counted
// apart (they feed the acceptance checks, not the size). Generated, vendored
// and minified files are skipped. The counting itself lives in unfold's
// lib/count.mjs, which this skill shares with unfold.

import { FILE_BYTES_MAX } from "../../../unfold/scripts/lib/count.mjs";

export { classifyPath, countFile, languageOf, largestFolders, listFiles, measureFiles, repoRoot } from "../../../unfold/scripts/lib/count.mjs";

export const LIMITS = Object.freeze({
  // Up to this many source lines, one design covers the whole system.
  smallMax: 60_000,
  // Above this, the system is too big to reconstruct even in parts: push back.
  humongousMin: 600_000,
  // The selected subsystems together must stay at or under this.
  selectionMax: 150_000,
  // With this many subsystems or fewer, all start selected; with more, none do.
  defaultAllMax: 4,
  // More subsystems than this can't be offered as a choice: push back.
  subsystemsMax: 16,
  // A huge system needs at least this many subsystems to choose from.
  subsystemsMin: 2,
  // Files larger than this are treated as generated or data.
  fileBytesMax: FILE_BYTES_MAX,
});

export function tierFor(lines, limits = LIMITS) {
  if (lines > limits.humongousMin) return "humongous";
  if (lines > limits.smallMax) return "huge";
  return "small";
}

// The default selection: all subsystems when there are few, none when there
// are many (the user must then pick at least one).
export function defaultSelection(subsystems, limits = LIMITS) {
  return subsystems.length <= limits.defaultAllMax ? subsystems.map((s) => s.id) : [];
}

// Splits the subsystems into groups of at most 4, one multi-select question
// each (a question takes at most 4 options).
export function questionGroups(subsystems, size = 4) {
  const groups = [];
  for (let i = 0; i < subsystems.length; i += size) groups.push(subsystems.slice(i, i + size).map((s) => s.id));
  return groups;
}

const ID = /^[a-z0-9][a-z0-9-]*$/;

// Checks the subsystem list of a huge system. Returns { errors, pushBack }.
export function checkSubsystems(subsystems, limits = LIMITS) {
  const errors = [];
  let pushBack = null;
  if (!Array.isArray(subsystems) || subsystems.length < limits.subsystemsMin) {
    errors.push(`a huge system needs at least ${limits.subsystemsMin} subsystems to choose from; split it into its big parts`);
    return { errors, pushBack };
  }
  if (subsystems.length > limits.subsystemsMax) {
    pushBack = `${subsystems.length} subsystems is more than ${limits.subsystemsMax}, too many to choose from: limit the scope, or merge small subsystems into larger ones`;
  }
  const seen = new Set();
  for (const [i, s] of subsystems.entries()) {
    const where = `subsystems[${i}]`;
    if (!s || typeof s !== "object") {
      errors.push(`${where} is not an object`);
      continue;
    }
    if (!ID.test(s.id || "")) errors.push(`${where}.id must be kebab case, got ${JSON.stringify(s.id)}`);
    else if (seen.has(s.id)) errors.push(`${where}.id ${s.id} is used twice`);
    seen.add(s.id);
    if (!s.title) errors.push(`${where} (${s.id}) has no title`);
    if (!s.summary) errors.push(`${where} (${s.id}) has no summary`);
    if (!Array.isArray(s.paths) || !s.paths.length) errors.push(`${where} (${s.id}) has no paths`);
  }
  return { errors, pushBack };
}

// Applies --include / --exclude / --all to a subsystem list.
// Returns { selected, errors }.
export function applySelection(subsystems, { include, exclude, all } = {}, limits = LIMITS) {
  const ids = subsystems.map((s) => s.id);
  const known = new Set(ids);
  const errors = [];
  const parse = (v) => (v ? String(v).split(",").map((x) => x.trim()).filter(Boolean) : []);
  const inc = parse(include);
  const exc = parse(exclude);
  for (const id of [...inc, ...exc]) if (!known.has(id)) errors.push(`unknown subsystem "${id}"; known: ${ids.join(", ")}`);
  let selected;
  if (all) selected = [...ids];
  else if (inc.length) selected = ids.filter((id) => inc.includes(id));
  else if (exc.length) selected = [...ids]; // "everything but these" is an explicit choice
  else selected = defaultSelection(subsystems, limits);
  selected = selected.filter((id) => !exc.includes(id));
  if (!errors.length && !selected.length) errors.push("select at least one subsystem");
  return { selected, errors };
}

// Checks specific to a comparison: change.json, and how the after blueprint
// relates to the current one.

const arr = (v) => (Array.isArray(v) ? v : []);

// Errors in change.json.
export function checkChange(change) {
  const errors = [];
  if (!change || typeof change !== "object" || Array.isArray(change)) return ["change.json must be a JSON object"];
  for (const k of ["label", "title", "summary", "base", "baseCommit", "headCommit", "mergeBase", "url", "kind"]) {
    if (change[k] !== undefined && typeof change[k] !== "string") errors.push(`change.${k} must be a string`);
  }
  if (change.points !== undefined && (!Array.isArray(change.points) || change.points.some((p) => typeof p !== "string"))) errors.push("change.points must be a list of strings");
  if (change.url && !/^https?:\/\//.test(change.url)) errors.push("change.url must start with http:// or https://");
  return errors;
}

// Warnings about the after blueprint compared with the current one.
export function checkPair(before, after, diff) {
  const warnings = [];
  const kinds = new Map(arr(before.nodes).map((n) => [n.id, n.kind || "service"]));
  arr(after.nodes).forEach((n) => {
    if (kinds.has(n.id) && kinds.get(n.id) !== (n.kind || "service")) {
      warnings.push(`node "${n.id}" was a ${kinds.get(n.id)} and is now a ${n.kind || "service"}; if it is a different part, give it a new id`);
    }
  });
  diff.moved.forEach((id) => warnings.push(`node "${id}" moved to another cell; keep unchanged parts where they were so the views line up`));
  return warnings;
}

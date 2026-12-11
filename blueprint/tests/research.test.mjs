import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkDossier, MARKER } from "../skills/research/scripts/lib/dossier.mjs";
import { checkBlueprint, readBlueprint } from "../skills/unfold/scripts/lib/check.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const exampleDir = join(root, "examples", "photo-sharing-research");
const example = () => readFileSync(join(exampleDir, "research.md"), "utf8");

const dossier = ({ sources, claims = "", flows, gaps = "- G1 [?] Unknown thing. Searched: the blog." } = {}) => `${MARKER}
# Thing: research dossier

- **Researched:** 2026-12-11

## Sources

| id | title | publisher | date | tier | url |
|---|---|---|---|---|---|
${sources ?? "| S1 | Docs | Owner | 2025-01 | 1 | https://docs.example.com |"}

## Components

${claims || "- C1 [V] The API stores rows. (S1)"}

## Flows

${flows ?? "### F1 Save\n1. The API stores a row. (C1)"}

## Gaps

${gaps}
`;

test("the example dossier has no errors, warnings or hints", () => {
  const r = checkDossier(example());
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.hints, []);
  assert.deepEqual(r.stats, { sources: 5, primary: 4, verified: 12, inferred: 1, gaps: 2, flows: 2, conflicts: 1 });
});

test("the example blueprint built from the dossier is clean in public-sources mode", () => {
  const m = readBlueprint(join(exampleDir, "blueprint.json"));
  assert.equal(m.generated.evidence, "public-sources");
  assert.equal(m.generated.commit, undefined, "a research blueprint has no commit");
  const r = checkBlueprint(m);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.hints, []);
  // Every source the dossier lists is in the blueprint's provenance, by id.
  const ids = [...example().matchAll(/^\| (S\d+) \|/gm)].map((x) => x[1]);
  for (const id of ids) assert.ok(m.generated.sources.some((s) => s.label.startsWith(`${id} ·`)), `${id} is in generated.sources`);
});

test("a verified claim needs a primary source or two secondary publishers", () => {
  const sources = [
    "| S1 | Forum thread | Forum | 2025 | 3 | https://forum.example.org/1 |",
    "| S2 | Interview | News A | 2025 | 2 | https://a.example.net/1 |",
    "| S3 | Write-up | News B | 2025 | 2 | https://b.example.net/1 |",
  ].join("\n");
  const claims = ["- C1 [V] Only a forum says so. (S1)", "- C2 [V] One paper says so. (S2)", "- C3 [V] Two papers say so. (S2, S3)"].join("\n");
  const r = checkDossier(dossier({ sources, claims, flows: "### F1 X\n1. Things happen. (C1, C2, C3)" }));
  assert.ok(r.errors.some((e) => /C1 is \[V\] but rests only on tier 3/.test(e)), r.errors.join("\n"));
  assert.ok(r.warnings.some((w) => /C2 is \[V\] on one secondary source/.test(w)), r.warnings.join("\n"));
  assert.ok(!r.errors.concat(r.warnings).some((m) => /C3/.test(m)));
});

test("inferred claims say what they follow from and why", () => {
  const claims = ["- C1 [V] The API stores rows. (S1)", "- C2 [I] A cache sits in front. (S1)", "- C3 [I] Rows are sharded. (from C1)", "- C4 [I] Reads are fast. (from C1, C9: because)", "- C5 [V] Copied. (from C1: reason)"].join("\n");
  const r = checkDossier(dossier({ claims, flows: "### F1 X\n1. Step. (C1, C2, C3, C4, C5)" }));
  assert.ok(r.errors.some((e) => /C2 is \[I\]: cite what it is inferred from/.test(e)), r.errors.join("\n"));
  assert.ok(r.warnings.some((w) => /C3 is \[I\] with no reasoning/.test(w)), r.warnings.join("\n"));
  assert.ok(r.errors.some((e) => /C4 cites C9, which is not in the dossier/.test(e)));
  assert.ok(r.errors.some((e) => /C5 is \[V\] but cites "from …"/.test(e)));
});

test("malformed lines, missing sections and uncited steps are errors", () => {
  const text = dossier({
    sources: "| S1 | Docs | Owner | someday | 4 | docs.example.com |",
    claims: "- C1 The API stores rows. (S1)\n- C2 [V] No citation here",
    flows: "### F1 Save\n1. The API stores a row.\n2. Then a row is read. (C7)",
    gaps: "- G1 Unknown thing",
  }).replace("## Gaps", "## Notes");
  const r = checkDossier(text.replace(MARKER, ""));
  const all = r.errors.join("\n");
  assert.match(all, /first line must be/);
  assert.match(all, /missing section "## Gaps"/);
  assert.match(all, /S1 needs a url/);
  assert.match(all, /S1: tier must be 1, 2 or 3/);
  assert.match(all, /a claim must read/);
  assert.match(all, /a flow step must end with the claims/);
  assert.match(all, /step cites C7, which is not in the dossier/);
  assert.ok(r.warnings.some((w) => /date "someday"/.test(w)));
  assert.ok(r.warnings.some((w) => /unknown section "## Notes"/.test(w)));
});

test("old sources and unused sources get hints", () => {
  const sources = "| S1 | Old talk | Owner | 2018 | 1 | https://talks.example.org/1 |\n| S2 | Unused | Owner | 2025 | 1 | https://docs.example.com/2 |";
  const r = checkDossier(dossier({ sources, claims: "- C1 [V] Workers read a queue. (S1)" }));
  assert.ok(r.hints.some((h) => /C1 rests only on sources from 2018 or earlier/.test(h)), r.hints.join("\n"));
  assert.ok(r.hints.some((h) => /S2 is cited by no claim/.test(h)));
  const ok = checkDossier(dossier({ sources, claims: "- C1 [V] As of 2018, workers read a queue. (S1)" }));
  assert.ok(!ok.hints.some((h) => /C1 rests only/.test(h)));
});

test("a gap says what was searched", () => {
  const r = checkDossier(dossier({ gaps: "- G1 [?] Which queue it uses." }));
  assert.ok(r.warnings.some((w) => /G1 doesn't say what was searched/.test(w)));
});

test("the check script exits 1 on errors and with --strict on warnings", () => {
  const script = join(root, "skills", "research", "scripts", "check.mjs");
  const out = execFileSync(process.execPath, [script, join(exampleDir, "research.md"), "--strict"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  assert.equal(out, "");
  assert.throws(() => execFileSync(process.execPath, [script, join(root, "README.md")], { stdio: "ignore" }));
});

test("source dates: updated and read dates, and claims that name a year", () => {
  const sources = [
    "| S1 | Old post | Owner | 2017-12 (updated 2020-06) | 1 | https://blog.example.com/1 |",
    "| S2 | Docs page | Owner | read 2026-12 | 1 | https://docs.example.com/2 |",
    "| S3 | Incident | Owner | 2019-01-04 | 1 | https://status.example.com/3 |",
  ].join("\n");
  const claims = ["- C1 [V] Jobs go through a queue. (S1)", "- C2 [V] The API limits posts. (S2)", "- C3 [V] On 2019-01-04 sends failed for an hour. (S3)"].join("\n");
  const r = checkDossier(dossier({ sources, claims, flows: "### F1 X\n1. Step. (C1, C2, C3)" }));
  assert.ok(!r.warnings.some((w) => /date/.test(w)), r.warnings.join("\n"));
  assert.ok(r.hints.some((h) => /C1 rests only on sources from 2020 or earlier/.test(h)), "the updated date counts");
  assert.ok(!r.hints.some((h) => /C2|C3/.test(h)), r.hints.join("\n"));
});

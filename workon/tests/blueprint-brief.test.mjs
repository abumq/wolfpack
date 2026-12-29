import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { brief, citedPaths, load } from "../scripts/blueprint-brief.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const examples = join(here, "..", "..", "blueprint", "examples");
const script = join(here, "..", "scripts", "blueprint-brief.mjs");

function repoWith(t, files) {
  const dir = mkdtempSync(join(tmpdir(), "workon-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...a], { encoding: "utf8" }).trim();
  const put = (path, body) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), body);
  };
  const commit = () => {
    git("add", ".");
    git("commit", "-qm", "x");
    return git("rev-parse", "HEAD");
  };
  git("init", "-q");
  for (const [p, b] of Object.entries(files)) put(p, b);
  return { dir, put, commit, first: commit() };
}

const small = (generated) => JSON.stringify({
  title: "Tiny",
  generated,
  nodes: [
    { id: "a", kind: "api", title: "API", col: 0, row: 0, detail: { summary: "Answers.", files: [{ path: "src/a.js", line: 3 }] } },
    { id: "b", kind: "store", title: "DB", inferred: true, col: 1, row: 0 },
  ],
  edges: [{ id: "a_b", from: "a", to: "b", label: "writes" }],
  failures: [{ id: "f", title: "DB is down", effect: "Requests fail.", source: "src/b.js:9" }],
});

test("keeps what the system is and drops the layout", () => {
  const out = brief(join(examples, "photo-sharing-unfold"));
  for (const h of ["Standing", "Overview", "Parts", "Connections", "Flows", "Decisions", "When things fail", "Numbers", "Caveats"]) {
    assert.match(out, new RegExp(`^## ${h}$`, "m"));
  }
  assert.match(out, /Upload straight to storage/);
  assert.doesNotMatch(out, /colSpan|gapX|undefined|\[object Object\]/);
});

test("includes every module page", () => {
  const out = brief(join(examples, "photo-sharing-modules", "blueprint.json"));
  assert.match(out, /^## Module: Accounts$/m);
  assert.match(out, /^## Module: Uploads$/m);
});

test("reads both sides of a preview", () => {
  for (const f of ["current.json", "after.json"]) assert.match(brief(join(examples, "photo-sharing-preview", f)), /^## Parts$/m);
});

test("a blueprint of another system is a reference", () => {
  assert.match(brief(join(examples, "photo-sharing-research")), /role: \*\*reference\*\*/);
});

test("a blueprint of this repository is a map, and lists what changed", (t) => {
  const r = repoWith(t, { "src/a.js": "1", "src/b.js": "1" });
  r.put("bp/blueprint.json", small({ commit: r.first }));
  assert.match(brief(join(r.dir, "bp"), r.dir), /None of its files changed/);
  r.put("src/b.js", "2");
  r.commit();
  const out = brief(join(r.dir, "bp"), r.dir);
  assert.match(out, /role: \*\*map\*\*/);
  assert.match(out, /exist here: 2 of 2/);
  assert.match(out, /Changed since it was made, so check these: `src\/b\.js`/);
  assert.match(out, /\*\*DB\*\* \(store\) \*\(inferred\)\*/);
  assert.match(out, /API → DB: writes/);
  assert.match(out, /Recovery: none given/);
});

test("a blueprint of something not built here is a target", (t) => {
  const r = repoWith(t, { "README.md": "x" });
  r.put("bp.json", small({}));
  assert.match(brief(join(r.dir, "bp.json"), r.dir), /role: \*\*target\*\*/);
});

test("a commit that isn't a hash never reaches git", (t) => {
  const r = repoWith(t, { "src/a.js": "1", "src/b.js": "1" });
  r.put("bp.json", small({ commit: "--output=pwned" }));
  assert.match(brief(join(r.dir, "bp.json"), r.dir), /its age is unknown/);
});

test("ignores paths outside the repository", () => {
  const pages = [{ data: { nodes: [{ detail: { files: [{ path: "../x" }, { path: "/etc/x" }, { path: "ok/x" }] } }] } }];
  assert.deepEqual(citedPaths(pages), ["ok/x"]);
});

test("says what is wrong with a bad file", (t) => {
  const r = repoWith(t, { "a.json": "{}", "b.json": "{" });
  assert.throws(() => load(join(r.dir, "a.json")), /isn't a blueprint/);
  assert.throws(() => load(join(r.dir, "b.json")), /not valid JSON/);
  const run = spawnSync("node", [script, join(r.dir, "none.json")], { encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /^error: no blueprint at/);
  assert.equal(spawnSync("node", [script]).status, 2);
});

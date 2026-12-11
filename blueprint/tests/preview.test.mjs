import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { diffBlueprints } from "../skills/preview/scripts/lib/diff.mjs";
import { buildMarked } from "../skills/preview/scripts/lib/mark.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scripts = join(root, "skills", "preview", "scripts");
const unfoldScripts = join(root, "skills", "unfold", "scripts");
const example = join(root, "examples", "photo-sharing-preview");
const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), "blueprint-preview-")));
const clone = (v) => JSON.parse(JSON.stringify(v));
const node = (script, args, opts = {}) => execFileSync(process.execPath, [join(scripts, script), ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts });

const minimal = () => ({
  title: "Tiny",
  nodes: [
    { id: "a", kind: "service", title: "A", meta: "2 replicas", col: 0, row: 0, detail: { summary: "a", files: [{ path: "a.go", line: 1 }], facts: [{ label: "Replicas", value: "2", source: "a.yaml:3" }] } },
    { id: "b", kind: "store", title: "B", col: 2, row: 0, rowSpan: 2, detail: { summary: "b", files: [{ path: "b.sql" }] }, tables: [{ id: "t", name: "t" }] },
    { id: "c", kind: "worker", title: "C", col: 0, row: 2, detail: { summary: "c", files: [{ path: "c.go" }] } },
  ],
  edges: [
    { id: "a_b", from: "a", to: "b.t", label: "write" },
    { id: "c_b", from: "c", to: "b.t", label: "read" },
  ],
  flows: [{ id: "f", title: "F", steps: [{ title: "write", text: "A writes.", edges: ["a_b"] }, { title: "read", text: "C reads.", edges: ["c_b"] }] }],
});

/* ---------- diff ---------- */

test("moves, label nudges and line numbers are not changes", () => {
  const a = minimal(), b = clone(a);
  b.nodes[0].detail.files[0].line = 99;
  b.nodes[0].detail.facts[0].source = "a.yaml:40";
  b.edges[0].labelAt = 0.3;
  b.nodes[2].row = 3;
  const d = diffBlueprints(a, b);
  assert.equal(d.empty, true);
  assert.deepEqual(d.moved, ["c"]);
});

test("added, removed and changed parts are found by id, with readable fields", () => {
  const a = minimal(), b = clone(a);
  b.nodes[0].meta = "4 replicas";
  b.nodes[0].detail.facts[0].value = "4";
  b.nodes = b.nodes.filter((n) => n.id !== "c");
  b.edges = b.edges.filter((e) => e.id !== "c_b");
  b.nodes.push({ id: "q", kind: "queue", title: "Q", col: 1, row: 2 });
  b.edges.push({ id: "a_q", from: "a", to: "q", label: "publish" });
  b.nodes[1].tables.push({ id: "u", name: "u" });
  b.flows[0].steps = [b.flows[0].steps[0], { title: "publish", text: "A publishes.", edges: ["a_q"] }];
  const d = diffBlueprints(a, b);
  assert.deepEqual(d.nodes.added, ["q"]);
  assert.deepEqual(d.nodes.removed, ["c"]);
  assert.deepEqual(d.nodes.changed.map((c) => c.id), ["a"]);
  assert.ok(d.nodes.changed[0].fields.includes("Replicas: 2 → 4"));
  assert.ok(d.nodes.changed[0].fields.includes("meta: 2 replicas → 4 replicas"));
  assert.deepEqual(d.tables.added, ["b.u"]);
  assert.deepEqual(d.edges.added, ["a_q"]);
  assert.deepEqual(d.edges.removed, ["c_b"]);
  const f = d.flows.changed[0];
  assert.equal(f.id, "f");
  // A step with a new title in the same place is the same step, reworded.
  assert.deepEqual(f.steps.added, []);
  assert.deepEqual(f.steps.changed.map((s) => s.index), [1]);
  assert.ok(f.steps.changed[0].fields.includes("title: read → publish"));
  b.flows[0].steps.push({ title: "log", text: "A logs.", edges: [] });
  assert.deepEqual(diffBlueprints(a, b).flows.changed[0].steps.added, [2]);
  assert.equal(d.empty, false);
});

test("steps match by title before position", () => {
  const a = minimal(), b = clone(a);
  b.flows[0].steps.reverse();
  const d = diffBlueprints(a, b);
  assert.deepEqual(d.flows.changed, [{ id: "f", fields: ["steps: reordered"], steps: { added: [], removed: [], changed: [] } }]);
});

/* ---------- marked blueprint ---------- */

test("the marked blueprint keeps removed parts in place and notes what changed", () => {
  const a = minimal(), b = clone(a);
  b.nodes = b.nodes.filter((n) => n.id !== "c");
  b.edges = b.edges.filter((e) => e.id !== "c_b");
  b.flows[0].steps.pop();
  b.nodes[0].meta = "4 replicas";
  const d = diffBlueprints(a, b);
  const { blueprint, marks, warnings } = buildMarked(a, b, d, { title: "Drop C", summary: "C is gone.", base: "main" });
  assert.deepEqual(warnings, []);
  assert.ok(blueprint.nodes.some((n) => n.id === "c" && /Removed/.test(n.detail.callout.text)));
  assert.ok(blueprint.edges.some((e) => e.id === "c_b"));
  assert.deepEqual(marks.nodes.removed, ["c"]);
  assert.deepEqual(marks.edges.removed, ["c_b"]);
  assert.match(blueprint.nodes.find((n) => n.id === "a").detail.callout.text, /Changed:.*4 replicas/);
  assert.match(blueprint.overview.title, /Drop C/);
  assert.match(blueprint.overview.text, /C is gone/);
  assert.match(blueprint.flows[0].steps[0].callout.text, /removes the step "read"/);
});

test("a removed node whose cell is taken is left out, with a warning", () => {
  const a = minimal(), b = clone(a);
  b.nodes = b.nodes.filter((n) => n.id !== "c");
  b.edges = b.edges.filter((e) => e.id !== "c_b");
  b.flows[0].steps.pop();
  b.nodes.push({ id: "d", kind: "worker", title: "D", col: 0, row: 2 });
  const { blueprint, warnings } = buildMarked(a, b, diffBlueprints(a, b));
  assert.ok(!blueprint.nodes.some((n) => n.id === "c"));
  assert.ok(!blueprint.edges.some((e) => e.id === "c_b"));
  assert.match(warnings.join("\n"), /removed node "c" can't be shown: "d" now sits in its cell/);
});

/* ---------- build ---------- */

function buildDir(files, extra = ["--no-strict"]) {
  const dir = tmp();
  for (const [name, v] of Object.entries(files)) writeFileSync(join(dir, name), JSON.stringify(v));
  node("build.mjs", [dir, ...extra]);
  return readFileSync(join(dir, "index.html"), "utf8");
}
const metaOf = (html) => {
  const m = /<script id="bp-preview-meta" type="application\/json">(.*?)<\/script>/s.exec(html);
  return m && JSON.parse(m[1]);
};

test("unfold's page template still has what the overlay hooks into", () => {
  const t = readFileSync(join(root, "skills", "unfold", "assets", "template.html"), "utf8");
  for (const s of ['<script id="blueprint-data" type="application/json">__BLUEPRINT_JSON__</script>', '<p class="sub" id="subtitle">', 'id="flowTabs"', 'id="diagram"', 'id="seq"', "</head>", "</body>", '"data-id": e.id', '"data-id": n.id', '"data-table": t.id', '"data-edge": e.id', '"data-node": nid', 'document.getElementById("blueprint-data").textContent']) {
    assert.ok(t.includes(s), `template has ${s}`);
  }
});

test("without after.json the page is a plain guide with no control", () => {
  const html = buildDir({ "current.json": minimal() });
  assert.equal(metaOf(html), null);
  assert.ok(!html.includes("bp-views"));
});

test("an after blueprint equal to the current one disables the control", () => {
  const a = minimal(), b = clone(a);
  b.generated = { commit: "abcdef1" };
  const html = buildDir({ "current.json": a, "after.json": b, "change.json": { label: "PR #7" } });
  const meta = metaOf(html);
  assert.equal(meta.same, true);
  assert.deepEqual(meta.views, ["current"]);
  assert.match(meta.sameText, /PR #7 doesn't change Tiny/);
  assert.ok(!html.includes('id="bp-blueprint-after"'));
});

test("a different after blueprint gives three views, safely embedded", () => {
  const a = minimal(), b = clone(a);
  b.nodes[0].title = "A </script><script>alert(1)</script>";
  const html = buildDir({ "current.json": a, "after.json": b, "change.json": { summary: "Renames A." } });
  const meta = metaOf(html);
  assert.equal(meta.same, false);
  assert.deepEqual(meta.views, ["current", "after", "marked"]);
  assert.deepEqual(meta.marks.nodes.changed, ["a"]);
  assert.ok(html.includes('id="bp-blueprint-after"') && html.includes('id="bp-blueprint-marked"'));
  assert.ok(!html.includes("<script>alert(1)"));
  assert.ok(html.indexOf('id="bp-blueprint-marked"') < html.indexOf("BlueprintLayout"), "the blueprints come before the page script");
});

test("a bad change.json or a broken after blueprint stops the build", () => {
  const a = minimal();
  assert.throws(() => buildDir({ "current.json": a, "after.json": clone(a), "change.json": { url: "javascript:alert(1)" } }));
  const b = clone(a);
  b.edges.push({ id: "x", from: "a", to: "nope" });
  assert.throws(() => buildDir({ "current.json": a, "after.json": b }));
});

test("the example comparison builds with no warnings", () => {
  const dir = tmp();
  cpSync(example, dir, { recursive: true });
  node("build.mjs", [dir, "--strict"]);
  const meta = metaOf(readFileSync(join(dir, "index.html"), "utf8"));
  assert.deepEqual(meta.marks.nodes, { added: ["dlq"], removed: ["email"], changed: ["worker"] });
});

/* ---------- git: resolve, outdir, worktree ---------- */

const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
function commit(cwd, file, text, msg) {
  mkdirSync(dirname(join(cwd, file)), { recursive: true });
  writeFileSync(join(cwd, file), text);
  git(cwd, "add", "-A");
  git(cwd, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-q", "-m", msg);
  return git(cwd, "rev-parse", "HEAD");
}
// A repo with an origin whose default branch is develop, plus a feature
// branch and a branch stacked on it.
function repo({ originHead = true } = {}) {
  const top = tmp();
  const origin = join(top, "origin.git");
  const dir = join(top, "shop");
  git(top, "init", "-q", "--bare", "-b", "develop", origin);
  git(top, "clone", "-q", origin, dir);
  git(dir, "checkout", "-q", "-b", "develop");
  commit(dir, "svc/a.go", "package a\n", "base");
  git(dir, "push", "-q", "-u", "origin", "develop");
  git(dir, "checkout", "-q", "-b", "feature");
  const f1 = commit(dir, "svc/b.go", "package b\n", "feature");
  git(dir, "checkout", "-q", "-b", "stacked");
  commit(dir, "svc/c.go", "package c\n", "stacked");
  git(dir, "checkout", "-q", "develop");
  commit(dir, "README.md", "hi\n", "develop moves on");
  git(dir, "push", "-q", "origin", "develop", "feature", "stacked");
  if (originHead) git(dir, "remote", "set-head", "origin", "develop");
  else git(dir, "remote", "set-head", "origin", "-d");
  return { dir, f1 };
}
// A gh stub: answers `gh pr view` from a JSON file, fails otherwise.
function ghStub(prs) {
  const bin = tmp();
  writeFileSync(join(bin, "prs.json"), JSON.stringify(prs));
  writeFileSync(join(bin, "gh"), `#!/usr/bin/env node
const prs = require(${JSON.stringify(join(bin, "prs.json"))});
const a = process.argv.slice(2);
if (a[0] !== "pr" || a[1] !== "view") process.exit(1);
const key = String(a[2]).replace(/^.*\\/pull\\//, "").replace(/^#/, "");
const pr = prs[key];
if (!pr) { console.error("no pull requests found"); process.exit(1); }
console.log(JSON.stringify(pr));
`);
  chmodSync(join(bin, "gh"), 0o755);
  return { ...process.env, PATH: `${bin}:${process.env.PATH}` };
}
const noGh = () => ghStub({});
const resolveIn = (cwd, args, env = noGh()) => JSON.parse(node("resolve.mjs", args, { cwd, env }));

test("a branch compares against the remote default branch from their merge base", () => {
  const { dir } = repo();
  const r = resolveIn(dir, ["--against", "feature", "--no-fetch"]);
  assert.equal(r.kind, "branch");
  assert.equal(r.base, "origin/develop");
  assert.equal(r.baseCommit, git(dir, "rev-parse", "origin/develop"));
  assert.equal(r.mergeBase, git(dir, "merge-base", "origin/develop", "feature"));
  assert.deepEqual(r.files.map((f) => [f.path, f.status]), [["svc/b.go", "A"]]);
  assert.equal(r.refSlug, "feature");
  assert.equal(r.merged, false);
});

test("a commit includes everything up to it; --base picks the baseline", () => {
  const { dir } = repo();
  const sha = git(dir, "rev-parse", "stacked");
  const all = resolveIn(dir, ["--against", sha, "--no-fetch"]);
  assert.equal(all.kind, "commit");
  assert.deepEqual(all.files.map((f) => f.path).sort(), ["svc/b.go", "svc/c.go"]);
  const stacked = resolveIn(dir, [`--against=${sha}`, "--base=feature", "--no-fetch"]);
  assert.equal(stacked.base, "feature");
  assert.deepEqual(stacked.files.map((f) => f.path), ["svc/c.go"]);
});

test("a PR uses its base branch, so a stacked PR compares against its parent", () => {
  const { dir } = repo();
  const head = git(dir, "rev-parse", "stacked");
  const env = ghStub({ 12: { number: 12, title: "Add C", url: "https://github.com/o/r/pull/12", baseRefName: "feature", headRefName: "stacked", headRefOid: head } });
  const r = resolveIn(dir, ["--against", "https://github.com/o/r/pull/12"], env);
  assert.equal(r.kind, "pr");
  assert.equal(r.label, "PR #12");
  assert.equal(r.refSlug, "pr-12");
  assert.equal(r.base, "origin/feature");
  assert.equal(r.headCommit, head);
  assert.deepEqual(r.files.map((f) => f.path), ["svc/c.go"]);
  const viaBranch = resolveIn(dir, ["--against", "stacked", "--no-fetch"], ghStub({ stacked: { number: 12, title: "Add C", url: "https://github.com/o/r/pull/12", baseRefName: "feature", state: "OPEN" } }));
  assert.equal(viaBranch.base, "origin/feature");
  assert.equal(viaBranch.label, "stacked (PR #12)");
});

test("without origin/HEAD the script asks for the base", () => {
  const { dir } = repo({ originHead: false });
  const r = resolveIn(dir, ["--against", "feature", "--no-fetch"]);
  assert.equal(r.needsBase, true);
  assert.deepEqual(r.candidates, ["develop"]);
});

test("an unknown ref and a PR without gh are clear errors", () => {
  const { dir } = repo();
  assert.throws(() => resolveIn(dir, ["--against", "nope", "--no-fetch"]), /not a PR, a branch/);
  assert.throws(() => resolveIn(dir, ["--against", "#5", "--no-fetch"]), /could not read PR #5 with gh/);
});

test("outdir puts a comparison next to unfold's guide and reuses it at the same commit", () => {
  const { dir } = repo();
  const env = { ...process.env };
  delete env.BLUEPRINT_DIR;
  const base = git(dir, "rev-parse", "origin/develop");
  const head = git(dir, "rev-parse", "feature");
  const unfold = JSON.parse(execFileSync(process.execPath, [join(unfoldScripts, "outdir.mjs"), "billing"], { cwd: dir, env, encoding: "utf8" }));
  writeFileSync(unfold.blueprint, JSON.stringify({ title: "Billing", generated: { commit: base.slice(0, 7) } }));
  const out = () => JSON.parse(node("outdir.mjs", ["Billing", "--ref", "feature", "--base-commit", base, "--head-commit", head], { cwd: dir, env }));
  let r = out();
  assert.equal(r.dir, join(dir, ".blueprint", "billing--vs-feature"));
  assert.equal(r.reuse, "unfold");
  assert.equal(r.afterStale, true);
  writeFileSync(r.current, JSON.stringify({ title: "Billing", generated: { commit: base } }));
  writeFileSync(r.after, JSON.stringify({ title: "Billing", generated: { commit: head.slice(0, 9) } }));
  r = out();
  assert.equal(r.reuse, "self");
  assert.equal(r.afterStale, false);
  const list = JSON.parse(execFileSync(process.execPath, [join(unfoldScripts, "outdir.mjs"), "--list"], { cwd: dir, env, encoding: "utf8" }));
  assert.deepEqual(list.diagrams.map((d) => d.slug), ["billing"], "unfold doesn't list comparisons");
  assert.equal(git(dir, "status", "--porcelain", "--untracked-files=all"), "");
});

test("worktree checks out a commit apart from the user's checkout and removes it", () => {
  const { dir } = repo();
  writeFileSync(join(dir, "dirty.txt"), "mine\n");
  const sha = git(dir, "rev-parse", "feature");
  const added = JSON.parse(node("worktree.mjs", ["add", "feature"], { cwd: dir }));
  assert.equal(added.commit, sha);
  assert.ok(existsSync(join(added.path, "svc", "b.go")));
  assert.ok(!existsSync(join(added.path, "dirty.txt")));
  assert.equal(git(dir, "rev-parse", "--abbrev-ref", "HEAD"), "develop");
  const again = JSON.parse(node("worktree.mjs", ["add", sha], { cwd: dir }));
  assert.equal(again.path, added.path);
  node("worktree.mjs", ["remove", sha], { cwd: dir });
  assert.ok(!existsSync(added.path));
  assert.ok(existsSync(join(dir, "dirty.txt")));
});

/* ---------- animations ---------- */

test("an animation-only change is a difference, and every view gets its animation", () => {
  const dir = tmp();
  const a = minimal();
  a.animations = [{ id: "m", title: "Motion", src: "before.html", flows: ["f"] }];
  const b = clone(a);
  b.animations[0].src = "after.html";
  assert.equal(diffBlueprints(a, b).empty, false);
  assert.deepEqual(diffBlueprints(a, b).animations.changed.map((x) => x.id), ["m"]);

  writeFileSync(join(dir, "before.html"), "<p>OLD-MOTION</p>");
  writeFileSync(join(dir, "after.html"), "<p>NEW-MOTION</p>");
  writeFileSync(join(dir, "current.json"), JSON.stringify(a));
  b.nodes[0].meta = "4 replicas";
  writeFileSync(join(dir, "after.json"), JSON.stringify(b));
  writeFileSync(join(dir, "change.json"), JSON.stringify({ label: "PR 1" }));
  const out = join(dir, "page.html");
  const log = execFileSync(process.execPath, [join(scripts, "build.mjs"), dir, "--out", out], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  assert.equal(log, "");
  const html = readFileSync(out, "utf8");
  const block = (id) => JSON.parse(new RegExp(`<script id="${id}" type="application/json">([\\s\\S]*?)</script>`).exec(html)[1]);
  assert.match(block("blueprint-data").animations[0].html, /OLD-MOTION/);
  assert.match(block("bp-blueprint-after").animations[0].html, /NEW-MOTION/);
  assert.match(block("bp-blueprint-marked").animations[0].html, /NEW-MOTION/);
  assert.match(block("blueprint-data").animations[0].html, /Content-Security-Policy/);

  writeFileSync(join(dir, "after.json"), JSON.stringify({ ...b, animations: [{ id: "m", title: "Motion", src: "gone.html", flows: ["f"] }] }));
  assert.throws(() => execFileSync(process.execPath, [join(scripts, "build.mjs"), dir, "--out", out], { stdio: "pipe" }));
});

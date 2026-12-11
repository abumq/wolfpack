import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkBlueprint } from "../skills/unfold/scripts/lib/check.mjs";
import { checkSet, findRoot, loadSet } from "../skills/unfold/scripts/lib/set.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scripts = join(root, "skills", "unfold", "scripts");
const exampleDir = join(root, "examples", "photo-sharing-modules");
const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), "blueprint-")));
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const writeJson = (p, o) => {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(o, null, 2));
};

// A copy of the example set in a temp folder, to change and build.
function exampleCopy() {
  const dir = join(tmp(), "guide");
  cpSync(exampleDir, dir, { recursive: true, filter: (src) => !src.endsWith("index.html") });
  return dir;
}

const node = (id, col, extra = {}) => ({ id, kind: "service", title: id, col, row: 0, detail: { summary: id, files: [{ path: `${id}.go` }] }, ...extra });
const tiny = (extra = {}) => ({
  title: "Tiny",
  nodes: [node("a", 0), node("b", 1)],
  edges: [{ id: "a_b", from: "a", to: "b", label: "call" }],
  flows: [{ id: "f", title: "F", steps: [{ title: "s", text: "t", edges: ["a_b"] }] }],
  ...extra,
});
const page = (file) => {
  const html = readFileSync(file, "utf8");
  const json = /<script id="blueprint-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1];
  return JSON.parse(json);
};

test("the example set has no errors, warnings or hints", () => {
  const r = checkSet(loadSet(join(exampleDir, "blueprint.json")));
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.hints, []);
});

test("a set builds one page per blueprint, each with the sidebar links", () => {
  const dir = exampleCopy();
  execFileSync("node", [join(scripts, "build.mjs"), join(dir, "blueprint.json"), "--strict"], { stdio: "pipe" });
  const overview = page(join(dir, "index.html"));
  assert.equal(overview.nav.current, null);
  assert.equal(overview.nav.root.href, "index.html");
  assert.deepEqual(overview.nav.modules.map((m) => m.href), ["modules/accounts/index.html", "modules/uploads/index.html"]);
  const accounts = page(join(dir, "modules", "accounts", "index.html"));
  assert.equal(accounts.nav.current, "accounts");
  assert.equal(accounts.nav.root.href, "../../index.html");
  assert.deepEqual(accounts.nav.modules.map((m) => m.href), ["index.html", "../uploads/index.html"]);
  const uploads = page(join(dir, "modules", "uploads", "index.html"));
  assert.ok(uploads.animations[0].html.includes("<"), "the module's animation is embedded");
});

test("building from a module blueprint builds the whole set", () => {
  const dir = exampleCopy();
  const modulePath = join(dir, "modules", "accounts", "blueprint.json");
  assert.equal(findRoot(modulePath), join(dir, "blueprint.json"));
  execFileSync("node", [join(scripts, "build.mjs"), modulePath], { stdio: "pipe" });
  for (const f of ["index.html", "modules/accounts/index.html", "modules/uploads/index.html"]) assert.ok(existsSync(join(dir, f)), f);
});

test("a set refuses a page path of its own", () => {
  const dir = exampleCopy();
  const r = spawnSync("node", [join(scripts, "build.mjs"), join(dir, "blueprint.json"), join(dir, "elsewhere.html")], { encoding: "utf8" });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /builds beside its blueprints/);
});

test("a single blueprint is not a set and gets no sidebar", () => {
  const dir = tmp();
  writeJson(join(dir, "blueprint.json"), tiny());
  assert.equal(findRoot(join(dir, "blueprint.json")), null);
  execFileSync("node", [join(scripts, "build.mjs"), join(dir, "blueprint.json")], { stdio: "pipe" });
  assert.equal(page(join(dir, "index.html")).nav, undefined);
});

test("module links and targets must name another module of the set", () => {
  const r = checkBlueprint(tiny({ nodes: [node("a", 0, { module: "billing" }), node("b", 1, { module: "nope" })], questions: [{ q: "q", a: "a", show: "module:nope" }] }), { modules: ["billing", "search"], current: "search" });
  const all = r.errors.join("\n");
  assert.doesNotMatch(all, /node "a"/);
  assert.match(all, /node "b": module "nope" is not another module/);
  assert.match(all, /show "module:nope"/);
  const self = checkBlueprint(tiny({ nodes: [node("a", 0, { module: "search" }), node("b", 1)] }), { modules: ["billing", "search"], current: "search" });
  assert.match(self.errors.join("\n"), /module "search" is not another module/);
  const lone = checkBlueprint(tiny({ nodes: [node("a", 0, { module: "billing" }), node("b", 1)] }));
  assert.match(lone.errors.join("\n"), /only a guide split into modules/);
});

test("a node that stands for a module needs no files", () => {
  const r = checkBlueprint(tiny({ nodes: [{ id: "a", kind: "service", title: "A", col: 0, row: 0, module: "x", detail: { summary: "a" } }, node("b", 1)], modules: [{ id: "x", title: "X" }, { id: "y", title: "Y" }] }));
  assert.deepEqual(r.warnings, []);
});

test("the modules list is checked", () => {
  const few = checkBlueprint(tiny({ modules: [{ id: "a", title: "A" }] }));
  assert.match(few.errors.join("\n"), /needs at least 2/);
  const many = checkBlueprint(tiny({ modules: Array.from({ length: 17 }, (_, i) => ({ id: `m${i}`, title: `M${i}` })) }));
  assert.match(many.errors.join("\n"), /more than 16/);
  const bad = checkBlueprint(tiny({ modules: [{ id: "Bad_Id", title: "A" }, { id: "b" }, { id: "b", title: "B" }] }));
  const all = bad.errors.join("\n");
  assert.match(all, /must be kebab case/);
  assert.match(all, /module "b" needs a title/);
  assert.match(all, /duplicate module id "b"/);
});

test("a missing module blueprint, and a module with modules, are errors", () => {
  const dir = tmp();
  writeJson(join(dir, "blueprint.json"), tiny({ modules: [{ id: "one", title: "One" }, { id: "two", title: "Two" }] }));
  writeJson(join(dir, "modules", "one", "blueprint.json"), tiny({ modules: [{ id: "x", title: "X" }, { id: "y", title: "Y" }] }));
  const r = checkSet(loadSet(join(dir, "blueprint.json")));
  const all = r.errors.join("\n");
  assert.match(all, /module "two": .* does not exist/);
  assert.match(all, /\[one\] a module can't have modules of its own/);
  const b = spawnSync("node", [join(scripts, "build.mjs"), join(dir, "blueprint.json")], { encoding: "utf8" });
  assert.equal(b.status, 1);
  assert.ok(!existsSync(join(dir, "index.html")), "nothing is built");
});

test("a big single blueprint gets a hint to split into modules", () => {
  const nodes = Array.from({ length: 19 }, (_, i) => node(`n${i}`, i));
  const r = checkBlueprint({ title: "Big", nodes });
  assert.ok(r.hints.some((h) => /split into modules/.test(h)));
});

test("size.mjs picks one page or modules by source lines", () => {
  const dir = tmp();
  mkdirSync(join(dir, "small"));
  writeFileSync(join(dir, "small", "a.go"), "package a\n\nfunc A() {}\n");
  const run = (p) => JSON.parse(execFileSync("node", [join(scripts, "size.mjs"), p], { cwd: dir, encoding: "utf8" }));
  assert.equal(run("small").layout, "single");
  mkdirSync(join(dir, "big", "billing"), { recursive: true });
  mkdirSync(join(dir, "big", "search"), { recursive: true });
  const body = (n) => Array.from({ length: n }, (_, i) => `x${i} = ${i}`).join("\n");
  writeFileSync(join(dir, "big", "billing", "a.py"), body(40_000));
  writeFileSync(join(dir, "big", "search", "b.py"), body(25_000));
  const big = run("big");
  assert.equal(big.layout, "modules");
  assert.equal(big.coarse, false);
  assert.deepEqual(big.largest.map((f) => f.path), ["big/billing", "big/search"]);
});

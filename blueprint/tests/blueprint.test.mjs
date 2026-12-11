import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkBlueprint, readBlueprint } from "../skills/unfold/scripts/lib/check.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scripts = join(root, "skills", "unfold", "scripts");
const examplePath = join(root, "examples", "photo-sharing-unfold", "blueprint.json");
const example = () => readBlueprint(examplePath);
const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), "blueprint-")));

const minimal = () => ({
  title: "Tiny",
  nodes: [
    { id: "a", kind: "service", title: "A", col: 0, row: 0, detail: { summary: "a", files: [{ path: "a.go", line: 1 }] } },
    { id: "b", kind: "store", title: "B", col: 1, row: 0, rowSpan: 2, detail: { summary: "b", files: [{ path: "b.sql" }] }, tables: [{ id: "t", name: "t" }] },
  ],
  edges: [{ id: "a_b", from: "a", to: "b.t", label: "write" }],
  flows: [{ id: "f", title: "F", steps: [{ title: "s", text: "t", edges: ["a_b"] }] }],
});

test("the example blueprint has no errors, warnings or hints", () => {
  const r = checkBlueprint(example());
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.hints, []);
});

test("every routed edge is orthogonal and ends on its nodes", () => {
  const m = example();
  const { layout } = checkBlueprint(m);
  for (const e of m.edges) {
    const pts = layout.edges[e.id].pts;
    assert.ok(pts.length >= 2, `${e.id} has a path`);
    for (let i = 0; i < pts.length - 1; i++) {
      const [p, q] = [pts[i], pts[i + 1]];
      assert.ok(Math.abs(p[0] - q[0]) < 0.01 || Math.abs(p[1] - q[1]) < 0.01, `${e.id} segment ${i} is axis-aligned`);
    }
  }
});

test("bad references, overlaps and duplicates are errors", () => {
  const m = minimal();
  m.nodes.push({ id: "c", title: "C", col: 0, row: 0 });
  m.nodes.push({ id: "a", title: "A again", col: 3, row: 3 });
  m.edges.push({ id: "bad", from: "a", to: "b.nope" });
  m.edges.push({ id: "loop", from: "a", to: "a" });
  m.flows[0].steps.push({ title: "x", text: "y", edges: ["missing"] });
  const r = checkBlueprint(m);
  const all = r.errors.join("\n");
  assert.match(all, /overlap at col 0, row 0/);
  assert.match(all, /duplicate node id "a"/);
  assert.match(all, /to "b.nope" is not a node or node.table/);
  assert.match(all, /self-loops/);
  assert.match(all, /unknown edge "missing"/);
});

test("decisions, failures, lifecycles and questions must point at real things", () => {
  const m = minimal();
  m.decisions = [{ id: "d", title: "D", why: "because", nodes: ["ghost"] }];
  m.failures = [{ id: "x", title: "X", effect: "breaks", edges: ["nope"] }];
  m.lifecycles = [{ id: "l", table: "b.t", states: [{ id: "new" }, { id: "done" }], transitions: [{ from: "new", to: "lost", by: "a_b" }, { from: "new", to: "done", by: "who" }] }];
  m.questions = [{ q: "Q?", a: "A.", show: "f/9" }, { q: "Q2?", a: "A.", show: "decision:d" }];
  const all = checkBlueprint(m).errors.join("\n");
  assert.match(all, /decisions "d": unknown node "ghost"/);
  assert.match(all, /failures "x": unknown edge "nope"/);
  assert.match(all, /to "lost" is not a state/);
  assert.match(all, /by "who" is not a node or an edge/);
  assert.match(all, /show "f\/9"/);
  assert.doesNotMatch(all, /decision:d/);
});

test("explanation gaps are hints, and hints never fail a strict build", () => {
  const dir = tmp();
  const m = minimal();
  m.nodes.push({ id: "c", kind: "service", title: "C", col: 3, row: 0, detail: { summary: "c", files: [{ path: "c.go" }] } });
  m.edges.push({ id: "a_c", from: "a", to: "c", label: "call" });
  const r = checkBlueprint(m);
  const hints = r.hints.join("\n");
  assert.deepEqual(r.warnings, []);
  assert.match(hints, /edge "a_c" is in no flow/);
  assert.match(hints, /no decisions/);
  assert.match(hints, /no failures/);
  const blueprintPath = join(dir, "blueprint.json");
  writeFileSync(blueprintPath, JSON.stringify(m));
  execFileSync(process.execPath, [join(scripts, "build.mjs"), blueprintPath, join(dir, "index.html"), "--strict"], { stdio: "pipe" });
});

test("decision refs are unique and resolve node chips; covers warns on missing items", () => {
  const m = minimal();
  m.decisions = [{ id: "d1", title: "One", why: "w", ref: ["D1", "D2"] }, { id: "d3", title: "Three", why: "w", ref: "D3" }];
  m.nodes[0].detail.decisions = ["D2", "d3", "a plain label"];
  m.caveats = ["Left out: the Redis rate limiter."];
  m.covers = ["D1", "D2", "D3", "redis rate limiter", "Kafka"];
  const r = checkBlueprint(m);
  assert.deepEqual(r.errors, []);
  assert.equal(r.warnings.length, 1);
  assert.match(r.warnings[0], /covers: 1 of 5 .*Kafka$/);
  m.decisions[1].ref = "D2";
  m.nodes[0].detail.decisions = ["D9"];
  const r2 = checkBlueprint(m);
  assert.ok(r2.errors.some((e) => /ref "D2" is also on decision "d1"/.test(e)));
  assert.ok(r2.warnings.some((w) => /decision "D9" is not a decision id or ref/.test(w)));
});

test("values that look like secrets are flagged", () => {
  const m = minimal();
  m.nodes[0].detail.summary = "Connects with postgres://app:hunter2hunter2@db:5432/app";
  m.nodes[1].detail.points = ["key AKIAABCDEFGHIJKLMNOP"];
  const w = checkBlueprint(m).warnings.join("\n");
  assert.match(w, /URL with a password/);
  assert.match(w, /AWS access key/);
});

test("too many tables for the box is a layout warning", () => {
  const m = minimal();
  m.nodes[1].rowSpan = 1;
  m.nodes[1].tables = Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, name: `t${i}` }));
  m.edges[0].to = "b.t0";
  assert.match(checkBlueprint(m).warnings.join("\n"), /tables need/);
});

test("build writes one self-contained page and escapes script breakouts", () => {
  const dir = tmp();
  const m = minimal();
  m.title = "Evil </script><script>alert(1)</script>";
  const blueprintPath = join(dir, "blueprint.json");
  const out = join(dir, "index.html");
  writeFileSync(blueprintPath, JSON.stringify(m));
  execFileSync(process.execPath, [join(scripts, "build.mjs"), blueprintPath, out], { stdio: "pipe" });
  const html = readFileSync(out, "utf8");
  assert.ok(!html.includes("__BLUEPRINT_JSON__") && !html.includes("__LAYOUT_JS__") && !html.includes("__TITLE__"));
  assert.ok(!html.includes("<script>alert(1)"), "blueprint text cannot open a script tag");
  assert.ok(!/<(script|link)[^>]+(src|href)=["']https?:/i.test(html), "no external scripts or styles");
});

test("build refuses a blueprint with errors", () => {
  const dir = tmp();
  const blueprintPath = join(dir, "blueprint.json");
  writeFileSync(blueprintPath, JSON.stringify({ title: "x", nodes: [] }));
  assert.throws(() => execFileSync(process.execPath, [join(scripts, "build.mjs"), blueprintPath, join(dir, "o.html")], { stdio: "pipe" }));
});

// outdir.mjs runs in a throwaway git repo, with BLUEPRINT_DIR unset unless a test sets it.
function outdir(cwd, args, env = {}) {
  const e = { ...process.env, ...env };
  if (!("BLUEPRINT_DIR" in env)) delete e.BLUEPRINT_DIR;
  return JSON.parse(execFileSync(process.execPath, [join(scripts, "outdir.mjs"), ...args], { cwd, env: e, encoding: "utf8" }));
}
function repo() {
  const dir = join(tmp(), "shop");
  mkdirSync(dir);
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return dir;
}

test("outdir defaults to a .blueprint folder that git ignores", () => {
  const dir = repo();
  const r = outdir(dir, ["Order Checkout"]);
  assert.equal(r.dir, join(dir, ".blueprint", "order-checkout"));
  assert.equal(r.from, "default");
  assert.equal(r.exists, false);
  assert.ok(existsSync(r.dir));
  assert.match(readFileSync(join(dir, ".blueprint", ".gitignore"), "utf8"), /^\*$/m);
  const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: dir, encoding: "utf8" });
  assert.equal(status.trim(), "", "the default folder adds nothing to git status");
});

test("outdir honours BLUEPRINT_DIR and adds a repo level outside the repo", () => {
  const dir = repo();
  const inside = outdir(dir, ["billing"], { BLUEPRINT_DIR: "docs/arch" });
  assert.equal(inside.dir, join(dir, "docs", "arch", "billing"));
  assert.equal(inside.from, "BLUEPRINT_DIR");
  assert.ok(!existsSync(join(dir, ".blueprint")), "no default folder when BLUEPRINT_DIR is set");
  const shared = join(tmp(), "diagrams");
  const outside = outdir(dir, ["billing"], { BLUEPRINT_DIR: shared });
  assert.equal(outside.dir, join(shared, basename(dir), "billing"));
});

test("outdir uses --dir as given and finds an existing blueprint for a refresh", () => {
  const dir = repo();
  const exact = outdir(dir, ["billing", "--dir", "somewhere/else"]);
  assert.equal(exact.dir, join(dir, "somewhere", "else"));
  const legacy = join(dir, "docs", "architecture", "billing");
  mkdirSync(legacy, { recursive: true });
  writeFileSync(join(legacy, "blueprint.json"), JSON.stringify({ title: "Billing" }));
  const found = outdir(dir, ["billing"]);
  assert.equal(found.dir, legacy);
  assert.equal(found.from, "existing");
  assert.equal(found.exists, true);
  const list = outdir(dir, ["--list"]);
  assert.deepEqual(list.diagrams.map((d) => [d.slug, d.title]), [["billing", "Billing"]]);
});

test("outdir renames a model.json from before 0.10 to blueprint.json", () => {
  const dir = repo();
  const old = join(dir, ".blueprint", "billing");
  mkdirSync(join(old, "modules", "invoices"), { recursive: true });
  writeFileSync(join(old, "model.json"), JSON.stringify({ title: "Billing", modules: [] }));
  writeFileSync(join(old, "modules", "invoices", "model.json"), JSON.stringify({ title: "Invoices" }));
  assert.deepEqual(outdir(dir, ["--list"]).diagrams.map((d) => [d.slug, d.title]), [["billing", "Billing"]], "--list finds it before the rename");
  const r = outdir(dir, ["billing"]);
  assert.equal(r.from, "existing");
  assert.equal(r.exists, true);
  assert.deepEqual(r.migrated, [join(old, "blueprint.json"), join(old, "modules", "invoices", "blueprint.json")]);
  assert.ok(!existsSync(join(old, "model.json")) && existsSync(join(old, "modules", "invoices", "blueprint.json")));
  assert.deepEqual(outdir(dir, ["billing"]).migrated, [], "nothing to rename the second time");
});

test("animations: one per flow, local html only, anim: show targets", () => {
  const m = minimal();
  m.animations = [{ id: "busy", title: "Busy", src: "busy.html", flows: ["f"] }];
  m.questions = [{ q: "q", a: "a", show: "anim:busy" }];
  assert.deepEqual(checkBlueprint(m).errors, []);

  m.animations.push({ id: "busy2", title: "Again", src: "again.html", flows: ["f"] });
  assert.ok(checkBlueprint(m).errors.some((e) => e.includes('flow "f" has two animations')));

  m.animations = [{ id: "web", title: "Web", src: "https://example.com/a.html" }, { id: "up", title: "Up", src: "../a.html" }, { id: "nope", title: "Nope", src: "a.html", flows: ["missing"] }];
  const errs = checkBlueprint(m).errors.join("\n");
  assert.match(errs, /must be a local file/);
  assert.match(errs, /must stay inside the blueprint's folder/);
  assert.match(errs, /flow "missing" does not exist/);
  assert.match(errs, /show "anim:busy"/);
});

test("build puts the animation inside the page, with a no-network policy", () => {
  const dir = tmp();
  const m = minimal();
  m.animations = [{ id: "busy", title: "Busy", src: "anim/busy.html", flows: ["f"] }];
  mkdirSync(join(dir, "anim"));
  writeFileSync(join(dir, "anim", "busy.html"), "<!doctype html><html><head><title>x</title></head><body><script>document.title='moved'</script></body></html>");
  const blueprintPath = join(dir, "blueprint.json");
  writeFileSync(blueprintPath, JSON.stringify(m));
  const out = join(dir, "index.html");
  execFileSync(process.execPath, [join(scripts, "build.mjs"), blueprintPath, out], { stdio: "pipe" });
  const html = readFileSync(out, "utf8");
  const data = JSON.parse(/<script id="blueprint-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1]);
  const a = data.animations[0];
  assert.match(a.html, /^<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none';/);
  assert.ok(a.html.includes("document.title='moved'"));
  assert.ok(a.html.includes('"blueprint-wheel"') && a.html.indexOf("blueprint-wheel") < a.html.indexOf("<title>"), "the zoom bridge goes into the head");
  assert.ok(!html.includes("<script>document.title"), "the animation's script stays inside the JSON");
  assert.ok(html.includes('id="vAnim"') && html.includes('sandbox="allow-scripts"'));

  writeFileSync(join(dir, "anim", "busy.html"), '<script src="https://cdn.example.com/x.js"></script>');
  // Warnings fail by default; --no-strict lets them through, and --strict is still accepted.
  const r = execFileSync(process.execPath, [join(scripts, "validate.mjs"), blueprintPath, "--no-strict"], { stdio: "pipe", encoding: "utf8" });
  assert.equal(r, "");
  assert.throws(() => execFileSync(process.execPath, [join(scripts, "validate.mjs"), blueprintPath], { stdio: "pipe" }));
  assert.throws(() => execFileSync(process.execPath, [join(scripts, "validate.mjs"), blueprintPath, "--strict"], { stdio: "pipe" }));
  assert.throws(() => execFileSync(process.execPath, [join(scripts, "build.mjs"), blueprintPath, out], { stdio: "pipe" }));
  execFileSync(process.execPath, [join(scripts, "build.mjs"), blueprintPath, out, "--no-strict"], { stdio: "pipe" });

  writeFileSync(blueprintPath, JSON.stringify({ ...m, animations: [{ id: "gone", title: "Gone", src: "gone.html", flows: ["f"] }] }));
  assert.throws(() => execFileSync(process.execPath, [join(scripts, "build.mjs"), blueprintPath, out], { stdio: "pipe" }));
});

test("a blueprint from public sources cites source links, not files", () => {
  const m = minimal();
  m.generated = { evidence: "public-sources", sources: [{ label: "S1 · Docs", url: "https://docs.example.com/a" }] };
  m.nodes.push({ id: "u", kind: "actor", title: "User", col: 0, row: 2, detail: { summary: "a person" } });
  m.decisions = [{ id: "d", title: "D", why: "w" }];
  m.failures = [{ id: "f", title: "F", effect: "e", nodes: ["a"], source: "S1" }];
  let r = checkBlueprint(m);
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.includes('node "a" links no source and is not marked inferred'), r.warnings.join("\n"));
  assert.ok(r.warnings.includes('decisions "d" names no source and is not marked inferred'), r.warnings.join("\n"));
  assert.ok(!r.warnings.some((w) => /node "u"|failures "f"|cites no files/.test(w)), "actors, cited failures and missing files are fine");

  m.nodes[0].detail.links = [{ label: "S1 · Docs", url: "https://docs.example.com/a" }];
  m.nodes[1].inferred = true;
  m.decisions[0].source = "S1";
  r = checkBlueprint(m);
  assert.ok(!r.warnings.some((w) => /source/.test(w)), r.warnings.join("\n"));

  m.generated.commit = "abc1234";
  m.generated.branch = "main";
  r = checkBlueprint(m);
  assert.ok(r.errors.some((e) => /generated.commit must be left out/.test(e)), r.errors.join("\n"));
  assert.ok(r.errors.some((e) => /generated.branch must be left out/.test(e)), r.errors.join("\n"));
  delete m.generated.commit;
  delete m.generated.branch;

  m.generated.sources = ["S1 · Docs"];
  assert.ok(checkBlueprint(m).warnings.some((w) => /generated.sources has no url/.test(w)));
  m.generated.evidence = "blogs";
  assert.ok(checkBlueprint(m).errors.some((e) => /generated.evidence "blogs"/.test(e)));
});

test("a page from public sources says what is not stated by a source", () => {
  const dir = tmp();
  const m = minimal();
  m.nodes[0].inferred = true;
  m.generated = { evidence: "public-sources", sources: [{ label: "S1 · Docs", url: "https://docs.example.com/a" }] };
  writeFileSync(join(dir, "blueprint.json"), JSON.stringify(m));
  execFileSync(process.execPath, [join(scripts, "build.mjs"), join(dir, "blueprint.json"), join(dir, "index.html"), "--no-strict"], { encoding: "utf8" });
  const html = readFileSync(join(dir, "index.html"), "utf8");
  assert.match(html, /FROM_SOURCES = !!\(M\.generated && M\.generated\.evidence === "public-sources"\)/);
  assert.match(html, /"evidence":"public-sources"/);
});

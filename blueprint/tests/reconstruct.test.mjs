import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  LIMITS, applySelection, checkSubsystems, classifyPath, defaultSelection, questionGroups, tierFor,
} from "../skills/reconstruct/scripts/lib/scope.mjs";
import { frontMatter, markdown, slug } from "../skills/reconstruct/scripts/lib/markdown.mjs";
import { checkDesign, readDesignDir } from "../skills/reconstruct/scripts/lib/check.mjs";
import { titleFor } from "../hooks/title.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scripts = join(root, "skills", "reconstruct", "scripts");
const example = join(root, "examples", "photo-sharing-reconstruct");
const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), "blueprint-reconstruct-")));
const subs = (n) => Array.from({ length: n }, (_, i) => ({ id: `s${i + 1}`, title: `S${i + 1}`, summary: "x", paths: [`s${i + 1}`] }));

// A copy of the example that a test can change.
function exampleCopy() {
  const dir = tmp();
  cpSync(example, dir, { recursive: true });
  rmSync(join(dir, "index.html"), { force: true });
  return dir;
}
const edit = (file, from, to) => {
  const text = readFileSync(file, "utf8");
  assert.ok(text.includes(from), `${file} contains ${from}`);
  writeFileSync(file, text.replace(from, to));
};
const check = (dir) => checkDesign(readDesignDir(dir));

// --- scope ---------------------------------------------------------------

test("the tier follows the source line count", () => {
  assert.equal(tierFor(1), "small");
  assert.equal(tierFor(LIMITS.smallMax), "small");
  assert.equal(tierFor(LIMITS.smallMax + 1), "huge");
  assert.equal(tierFor(LIMITS.humongousMin), "huge");
  assert.equal(tierFor(LIMITS.humongousMin + 1), "humongous");
});

test("4 or fewer subsystems start selected; more start unselected", () => {
  assert.deepEqual(defaultSelection(subs(1)), ["s1"]);
  assert.deepEqual(defaultSelection(subs(4)), ["s1", "s2", "s3", "s4"]);
  assert.deepEqual(defaultSelection(subs(5)), []);
  assert.deepEqual(questionGroups(subs(9)), [["s1", "s2", "s3", "s4"], ["s5", "s6", "s7", "s8"], ["s9"]]);
});

test("a selection needs at least one subsystem, and only known ones", () => {
  assert.deepEqual(applySelection(subs(3)).selected, ["s1", "s2", "s3"]);
  assert.deepEqual(applySelection(subs(6)).errors, ["select at least one subsystem"]);
  assert.deepEqual(applySelection(subs(6), { include: "s2,s5" }), { selected: ["s2", "s5"], errors: [] });
  assert.deepEqual(applySelection(subs(6), { exclude: "s1" }).selected, ["s2", "s3", "s4", "s5", "s6"]);
  assert.deepEqual(applySelection(subs(3), { exclude: "s1,s2,s3" }).errors, ["select at least one subsystem"]);
  assert.match(applySelection(subs(3), { include: "nope" }).errors[0], /unknown subsystem "nope"/);
  assert.deepEqual(applySelection(subs(6), { all: true }).selected.length, 6);
});

test("more than 16 subsystems is a push back; fewer than 2 is an error", () => {
  assert.equal(checkSubsystems(subs(16)).pushBack, null);
  assert.match(checkSubsystems(subs(17)).pushBack, /limit the scope/);
  assert.match(checkSubsystems(subs(1)).errors[0], /at least 2 subsystems/);
  assert.match(checkSubsystems([...subs(2), { id: "s1", title: "x", summary: "y", paths: ["a"] }]).errors[0], /used twice/);
});

test("paths are classified as code, test or skipped", () => {
  assert.equal(classifyPath("services/api/main.go"), "code");
  assert.equal(classifyPath("services/api/main_test.go"), "test");
  assert.equal(classifyPath("web/src/App.test.tsx"), "test");
  assert.equal(classifyPath("web/src/__tests__/a.ts"), "test");
  assert.equal(classifyPath("services/api/mock_store.go"), "test");
  assert.equal(classifyPath("node_modules/x/index.js"), "skip");
  assert.equal(classifyPath("api/v1/user.pb.go"), "skip");
  assert.equal(classifyPath("web/dist/app.min.js"), "skip");
  assert.equal(classifyPath("README.md"), "skip");
  assert.equal(classifyPath("package-lock.json"), "skip");
  assert.equal(classifyPath("db/migrations/0001_init.sql"), "code");
  assert.equal(classifyPath("Dockerfile"), "code");
});

// A git repository with `lines` lines of Go spread over the given folders.
function fakeRepo(folders) {
  const dir = tmp();
  execFileSync("git", ["init", "-q"], { cwd: dir });
  for (const [folder, lines] of Object.entries(folders)) {
    mkdirSync(join(dir, folder), { recursive: true });
    // Files under 1 MB each, so none is skipped as generated.
    const per = 40_000;
    for (let k = 0; k * per < lines; k++) {
      const n = Math.min(per, lines - k * per);
      writeFileSync(join(dir, folder, `f${k}.go`), "x := 1\n".repeat(n));
    }
    writeFileSync(join(dir, folder, "a_test.go"), "t := 1\n".repeat(10));
    writeFileSync(join(dir, folder, "gen.go"), "// Code generated by x. DO NOT EDIT.\n" + "y := 2\n".repeat(50));
  }
  execFileSync("git", ["add", "-A"], { cwd: dir });
  return dir;
}
const scope = (cwd, ...args) => spawnSync(process.execPath, [join(scripts, "scope.mjs"), ...args], { cwd, encoding: "utf8" });

test("scope measure: a small system needs no selection", () => {
  const repo = fakeRepo({ "svc/a": 1200, "svc/b": 800 });
  const f = join(repo, "scope.json");
  writeFileSync(f, JSON.stringify({ subject: "svc", paths: ["svc"] }));
  const r = scope(repo, "measure", f);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.tier, "small");
  assert.equal(out.action, "design-all");
  assert.equal(out.lines, 2000, "tests and generated files are not counted");
  assert.equal(out.testLines, 20);
});

test("scope measure and select: a huge system lists, then chooses subsystems", () => {
  const repo = fakeRepo({ "svc/a": 30_000, "svc/b": 25_000, "svc/c": 10_000, "svc/d": 5_000, "svc/e": 1_000 });
  const f = join(repo, "scope.json");
  writeFileSync(f, JSON.stringify({ subject: "svc", paths: ["svc"] }));
  let out = JSON.parse(scope(repo, "measure", f).stdout);
  assert.equal(out.tier, "huge");
  assert.equal(out.action, "list-subsystems");

  const s = JSON.parse(readFileSync(f, "utf8"));
  s.subsystems = ["a", "b", "c", "d", "e"].map((id) => ({ id, title: id.toUpperCase(), summary: `part ${id}`, paths: [`svc/${id}`] }));
  writeFileSync(f, JSON.stringify(s));
  out = JSON.parse(scope(repo, "measure", f).stdout);
  assert.equal(out.action, "choose-subsystems");
  assert.equal(out.mustChoose, true, "5 subsystems: none start selected");
  assert.deepEqual(out.defaultSelected, []);
  assert.deepEqual(out.questions, [["a", "b", "c", "d"], ["e"]]);
  assert.equal(out.subsystems.find((x) => x.id === "a").lines, 30_000);

  let r = scope(repo, "select", f);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /at least one/);

  r = scope(repo, "select", f, "--include", "b,d");
  assert.equal(r.status, 0, r.stderr);
  out = JSON.parse(r.stdout);
  assert.deepEqual(out.selected, ["b", "d"]);
  assert.deepEqual(out.excluded, ["a", "c", "e"]);
  assert.equal(out.lines, 30_000);
  assert.deepEqual(JSON.parse(readFileSync(f, "utf8")).selected, ["b", "d"]);
});

test("scope measure: 4 subsystems all start selected", () => {
  const repo = fakeRepo({ "svc/a": 30_000, "svc/b": 25_000, "svc/c": 10_000, "svc/d": 5_000 });
  const f = join(repo, "scope.json");
  writeFileSync(f, JSON.stringify({ subject: "svc", paths: ["svc"], subsystems: ["a", "b", "c", "d"].map((id) => ({ id, title: id, summary: id, paths: [`svc/${id}`] })) }));
  const out = JSON.parse(scope(repo, "measure", f).stdout);
  assert.equal(out.mustChoose, false);
  assert.deepEqual(out.defaultSelected, ["a", "b", "c", "d"]);
  assert.ok(out.subsystems.every((x) => x.selected));
});

test("scope: a humongous system and an oversized selection push back", () => {
  const big = fakeRepo({ "mono/a": 400_000, "mono/b": 250_000 });
  const f = join(big, "scope.json");
  writeFileSync(f, JSON.stringify({ subject: "mono", paths: ["mono"] }));
  let r = scope(big, "measure", f);
  assert.equal(r.status, 3);
  let out = JSON.parse(r.stdout);
  assert.equal(out.tier, "humongous");
  assert.equal(out.action, "push-back");
  assert.deepEqual(out.largest.map((x) => x.path), ["mono/a", "mono/b"]);

  const huge = fakeRepo({ "svc/a": 90_000, "svc/b": 80_000, "svc/c": 5_000 });
  const g = join(huge, "scope.json");
  writeFileSync(g, JSON.stringify({ subject: "svc", paths: ["svc"], subsystems: ["a", "b", "c"].map((id) => ({ id, title: id, summary: id, paths: [`svc/${id}`] })) }));
  assert.equal(scope(huge, "measure", g).status, 0);
  r = scope(huge, "select", g, "--all");
  assert.equal(r.status, 3, "170k selected is over the 150k budget");
  out = JSON.parse(r.stdout);
  assert.equal(out.action, "push-back");
  assert.equal(scope(huge, "select", g, "--exclude", "a").status, 0);
});

// --- markdown ------------------------------------------------------------

test("markdown escapes raw HTML and drops unsafe links", () => {
  const html = markdown('<script>alert(1)</script>\n\n[x](javascript:alert(1)) [ok](https://e.com) [doc](chunks/01-a.md) `<b>`');
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(!/href="javascript/i.test(html));
  assert.ok(html.includes('href="https://e.com"'));
  assert.ok(html.includes('href="chunks/01-a.md"'));
  assert.ok(html.includes("<code>&lt;b&gt;</code>"));
});

test("markdown renders nested lists, tables, mermaid and markers", () => {
  const html = markdown("- a\n  - b\n- c\n\n| x | y \\| z |\n|---|---|\n| `p|q` | 2 |\n\n```mermaid\nA-->B\n```\n\nIt is [inferred] and [unknown].");
  assert.match(html, /<ul><li>a<ul><li>b<\/li><\/ul><\/li><li>c<\/li><\/ul>/);
  assert.match(html, /<th>y \| z<\/th>/);
  assert.match(html, /<td><code>p\|q<\/code><\/td>/);
  assert.match(html, /<pre class="mermaid">A--&gt;B<\/pre>/);
  assert.match(html, /mark-inferred/);
  assert.match(html, /mark-unknown/);
});

test("heading anchors follow GitHub's rules", () => {
  assert.equal(slug("D1: Upload straight to storage with a signed URL"), "d1-upload-straight-to-storage-with-a-signed-url");
  assert.equal(slug("Reports and `audit_log`"), "reports-and-audit_log");
  assert.deepEqual(frontMatter("---\na: 1\nb: [x, y]\n---\n# T").meta, { a: "1", b: ["x", "y"] });
});

// --- design check ---------------------------------------------------------

test("the example design has no errors, warnings or hints", () => {
  const r = check(example);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.hints, []);
  assert.equal(r.stats.chunks, 3);
  assert.equal(r.stats.decisions, 3);
  assert.equal(r.stats.estimate, 4300);
  assert.equal(r.stats.chunkEstimate, 4300);
});

test("the checker finds a missing section and a decision with no evidence", () => {
  const dir = exampleCopy();
  edit(join(dir, "design.md"), "## Configuration\n", "## Config\n");
  edit(join(dir, "design.md"), "**Evidence:** evidenced — `infra/pubsub.tf:3`, `services/worker/main.go:27`", "");
  const { errors } = check(dir);
  assert.ok(errors.some((e) => /no "## Configuration" section/.test(e)), errors.join("\n"));
  assert.ok(errors.some((e) => /D2 has no "Evidence/.test(e)), errors.join("\n"));
});

test("the checker finds bad chunk order, numbering and links", () => {
  const dir = exampleCopy();
  edit(join(dir, "chunks", "01-data-model-and-storage.md"), "## Depends on\n\nNone.", "## Depends on\n\nChunk 03.");
  writeFileSync(join(dir, "chunks", "05-extra.md"), "# Chunk 05: Extra\n");
  edit(join(dir, "design.md"), "## Estimate", "4. [04 Missing](chunks/04-missing.md): not written.\n\n## Estimate");
  const { errors } = check(dir);
  assert.ok(errors.some((e) => /can depend only on earlier chunks/.test(e)), errors.join("\n"));
  assert.ok(errors.some((e) => /found 05 at position 4/.test(e)), errors.join("\n"));
  assert.ok(errors.some((e) => /doesn't link chunks\/05-extra\.md/.test(e)), errors.join("\n"));
  assert.ok(errors.some((e) => /chunks\/05-extra\.md: no "## Goal" section/.test(e)), errors.join("\n"));
  assert.ok(errors.some((e) => /links chunk 04, which doesn't exist/.test(e)), errors.join("\n"));
});

test("the checker warns about secrets, broken anchors and oversized chunks", () => {
  const dir = exampleCopy();
  edit(join(dir, "design.md"), "| `DATABASE_URL` | secret | |", "| `DATABASE_URL` | secret | postgres://app:hunter2secret@db:5432/photos |");
  edit(join(dir, "chunks", "02-photos-api.md"), "(../design.md#uploads)", "(../design.md#upload-endpoint)");
  edit(join(dir, "chunks", "03-worker-and-cleanup.md"), "~1,800 lines", "~3,500 lines");
  const { warnings } = check(dir);
  assert.ok(warnings.some((w) => /a URL with a password/.test(w)), warnings.join("\n"));
  assert.ok(warnings.some((w) => /#upload-endpoint points at a heading that doesn't exist/.test(w)), warnings.join("\n"));
  assert.ok(warnings.some((w) => /3500 lines is more than 3000; split the chunk/.test(w)), warnings.join("\n"));
});

test("a huge design must name its included subsystems", () => {
  const dir = exampleCopy();
  edit(join(dir, "design.md"), "tier: small", "tier: huge");
  assert.ok(check(dir).errors.some((e) => /needs "included/.test(e)));
  edit(join(dir, "design.md"), "tier: huge", "tier: huge\nincluded: [api, worker]");
  assert.deepEqual(check(dir).errors, []);
});

// --- build and folder ----------------------------------------------------

test("build writes a page whose only network request is the pinned Mermaid script", () => {
  const dir = exampleCopy();
  const r = spawnSync(process.execPath, [join(scripts, "build.mjs"), dir, "--strict"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(join(dir, "index.html"), "utf8");
  assert.ok(!/<(script|link|img)[^>]+(src|href)=["']https?:/i.test(html), "no external tags in the markup");
  const urls = [...new Set(html.match(/https?:\/\/[^"'\s)<>]+/g) || [])];
  assert.deepEqual(urls, ["https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.min.js"]);
  assert.match(html, /MERMAID_SRI = "sha256-[A-Za-z0-9+/]{43}="/);
  assert.match(html, /crossOrigin = "anonymous"/);
  assert.match(html, /data-claude-mermaid-claimed/, "steps aside for an artifact viewer's own Mermaid");
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const hrefs = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.ok(hrefs.length > 20);
  for (const h of hrefs) assert.ok(ids.has(h), `#${h} resolves`);
  assert.ok(html.includes('id="c03"'));
  assert.ok(html.includes("3 chunks · ~4,300 lines"));
});

test("build refuses a design with errors", () => {
  const dir = exampleCopy();
  edit(join(dir, "design.md"), "target: same-stack", "target: anything");
  const r = spawnSync(process.execPath, [join(scripts, "build.mjs"), dir], { encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /target must be one of/);
  assert.ok(!existsSync(join(dir, "index.html")));
});

test("outdir puts a reconstruction next to unfold's folder", () => {
  const repo = tmp();
  execFileSync("git", ["init", "-q"], { cwd: repo });
  const run = (...a) => JSON.parse(execFileSync(process.execPath, [join(scripts, "outdir.mjs"), ...a], { cwd: repo, encoding: "utf8", env: { ...process.env, BLUEPRINT_DIR: "" } }));
  const out = run("Billing Service");
  assert.equal(out.dir, join(repo, ".blueprint", "billing-service--reconstruct"));
  assert.equal(out.exists, false);
  assert.ok(existsSync(join(out.dir, "chunks")));
  assert.equal(readFileSync(join(repo, ".blueprint", ".gitignore"), "utf8").trim().split("\n").pop(), "*");
  writeFileSync(out.design, "---\ntitle: Billing\n---\n");
  assert.equal(run("billing-service").from, "existing");
  assert.deepEqual(run("--list").designs.map((d) => [d.slug, d.title]), [["billing-service", "Billing"]]);
});

test("the session title names a reconstruction", () => {
  assert.equal(titleFor("/blueprint:reconstruct the billing service --include invoicing,payments --target portable"), "Blueprint reconstruct: Billing service");
  assert.equal(titleFor("/blueprint:reconstruct reverse-engineer the search pipeline docs/search.md"), "Blueprint reconstruct: Search pipeline");
  assert.equal(titleFor("/blueprint:reconstruct"), "Blueprint reconstruct");
  assert.equal(titleFor("/blueprint:reconstructx billing"), null);
});

test("the theme button is a sun or moon icon on every page", () => {
  for (const t of ["skills/unfold/assets/template.html", "skills/reconstruct/assets/template.html"]) {
    const html = readFileSync(join(root, t), "utf8");
    const button = /<button[^>]*id="theme"[^>]*>([\s\S]*?)<\/button>/.exec(html);
    assert.ok(button, `${t} has a theme button`);
    assert.match(button[0], /aria-label="Switch light or dark"/, t);
    assert.match(button[1], /class="ico-sun"/, t);
    assert.match(button[1], /class="ico-moon"/, t);
    assert.equal(button[1].replace(/<[^>]*>/g, "").trim(), "", `${t}: no text in the button`);
  }
});

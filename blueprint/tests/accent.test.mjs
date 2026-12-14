import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ACCENTS, ACCENT_NAMES, parseColorArg, pickAccent } from "../skills/unfold/scripts/lib/accent.mjs";
import { checkBlueprint, readBlueprint } from "../skills/unfold/scripts/lib/check.mjs";
import { checkSet, loadSet } from "../skills/unfold/scripts/lib/set.mjs";
import { checkDesign, readDesignDir } from "../skills/reconstruct/scripts/lib/check.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const skills = join(root, "skills");
const examples = join(root, "examples");
const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), "blueprint-accent-")));
const copy = (name) => {
  const dir = join(tmp(), name);
  cpSync(join(examples, name), dir, { recursive: true });
  return dir;
};
const run = (script, args) => spawnSync(process.execPath, [join(skills, script), ...args], { encoding: "utf8" });
const accentOf = (html) => /<style id="bp-accent" data-accent="(\w+)">/.exec(html)?.[1];
const editJson = (p, f) => writeFileSync(p, JSON.stringify(f(JSON.parse(readFileSync(p, "utf8")))));

// WCAG relative luminance and contrast ratio.
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("every accent keeps text readable in both themes", () => {
  // The panels and backgrounds of unfold's and reconstruct's templates.
  const surfaces = { light: ["#FFFFFF", "#F3F4F6", "#F6F7F9"], dark: ["#141A21", "#0D1116", "#191F27", "#12161C"] };
  for (const [name, a] of Object.entries(ACCENTS)) {
    for (const theme of ["light", "dark"]) {
      const [accent, soft] = a[theme];
      for (const bg of surfaces[theme]) assert.ok(ratio(accent, bg) >= 4.5, `${name} ${theme}: ${accent} on ${bg} is ${ratio(accent, bg).toFixed(2)}`);
      assert.ok(ratio(accent, soft) >= 4.5, `${name} ${theme}: ${accent} on its soft tint ${soft} is ${ratio(accent, soft).toFixed(2)}`);
    }
  }
  assert.deepEqual(ACCENT_NAMES, ["green", "blue", "purple", "red", "pink", "orange", "teal", "indigo", "gray"]);
});

test("--color is read in both forms, checked, and wins over the saved accent", () => {
  assert.deepEqual(parseColorArg(["a.json", "--color", "blue", "--no-strict"]), { color: "blue", rest: ["a.json", "--no-strict"] });
  assert.deepEqual(parseColorArg(["--color=pink", "a.json"]), { color: "pink", rest: ["a.json"] });
  assert.deepEqual(parseColorArg(["a.json"], {}), { color: undefined, rest: ["a.json"] });
  assert.throws(() => parseColorArg(["--color", "yellow"]), /green, blue, purple, red, pink, orange, teal, indigo, gray/);
  assert.throws(() => parseColorArg(["--color"]), /got ""/);
  // npm run without "--" keeps --color for itself and passes the bare name on.
  const npm = { npm_lifecycle_event: "build:unfold" };
  assert.deepEqual(parseColorArg(["a.json", "pink"], npm), { color: "pink", rest: ["a.json"] });
  assert.deepEqual(parseColorArg(["a.json", "out.html"], npm), { color: undefined, rest: ["a.json", "out.html"] });
  assert.deepEqual(parseColorArg(["a.json", "pink"], {}), { color: undefined, rest: ["a.json", "pink"] });
  assert.equal(pickAccent("red", "blue"), "red");
  assert.equal(pickAccent(undefined, "blue"), "blue");
  assert.equal(pickAccent(undefined, undefined), "green");
});

test("an unknown accent in a blueprint or design.md is an error", () => {
  const b = readBlueprint(join(examples, "photo-sharing-unfold", "blueprint.json"));
  assert.deepEqual(checkBlueprint({ ...b, accent: "purple" }).errors, []);
  assert.ok(checkBlueprint({ ...b, accent: "yellow" }).errors.some((e) => e.startsWith('accent must be one of')));

  const dir = copy("photo-sharing-reconstruct");
  const design = join(dir, "design.md");
  writeFileSync(design, readFileSync(design, "utf8").replace(/^---\n/, "---\naccent: navy\n"));
  assert.ok(checkDesign(readDesignDir(dir)).errors.some((e) => e.includes("accent must be one of")));
});

test("unfold: the default is green, the blueprint's accent applies, --color overrides it", () => {
  const dir = copy("photo-sharing-unfold");
  const bp = join(dir, "blueprint.json");
  const out = join(dir, "index.html");
  const build = (...extra) => {
    const r = run("unfold/scripts/build.mjs", [bp, out, "--no-strict", ...extra]);
    assert.equal(r.status, 0, r.stderr);
    return readFileSync(out, "utf8");
  };
  let html = build();
  assert.equal(accentOf(html), "green");
  assert.ok(html.includes(`--accent:${ACCENTS.green.light[0]}`) && html.includes(`--accent:${ACCENTS.green.dark[0]}`));
  assert.ok(html.indexOf('id="bp-accent"') > html.indexOf("</style>"), "the accent style comes after the template's");

  editJson(bp, (b) => ({ ...b, accent: "purple" }));
  assert.equal(accentOf(build()), "purple");
  html = build("--color", "red");
  assert.equal(accentOf(html), "red");
  assert.ok(html.includes(`:root[data-theme="dark"]{--accent:${ACCENTS.red.dark[0]};--accent-soft:${ACCENTS.red.dark[1]}}`));

  const bad = run("unfold/scripts/build.mjs", [bp, out, "--color", "yellow"]);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--color must be one of green, blue, purple, red, pink, orange, teal, indigo, gray/);
});

test("unfold modules: every page uses the overview's accent, and a module's own is a warning", () => {
  const dir = copy("photo-sharing-modules");
  editJson(join(dir, "blueprint.json"), (b) => ({ ...b, accent: "blue" }));
  const r = run("unfold/scripts/build.mjs", [join(dir, "blueprint.json"), "--no-strict"]);
  assert.equal(r.status, 0, r.stderr);
  for (const page of ["index.html", "modules/accounts/index.html", "modules/uploads/index.html"]) {
    assert.equal(accentOf(readFileSync(join(dir, page), "utf8")), "blue", page);
  }

  editJson(join(dir, "modules", "uploads", "blueprint.json"), (b) => ({ ...b, accent: "pink" }));
  const warnings = checkSet(loadSet(join(dir, "blueprint.json"))).warnings;
  assert.ok(warnings.some((w) => w.startsWith('[uploads] accent "pink" is ignored')), warnings.join("\n"));
});

test("preview takes current.json's accent and --color", () => {
  const dir = copy("photo-sharing-preview");
  const out = join(dir, "index.html");
  const build = (...extra) => {
    const r = run("preview/scripts/build.mjs", [dir, "--no-strict", ...extra]);
    assert.equal(r.status, 0, r.stderr);
    return readFileSync(out, "utf8");
  };
  assert.equal(accentOf(build()), "green");
  editJson(join(dir, "current.json"), (b) => ({ ...b, accent: "pink" }));
  assert.equal(accentOf(build()), "pink");
  assert.equal(accentOf(build("--color=blue")), "blue");
});

test("reconstruct is green by default, and takes accent: and --color", () => {
  const dir = copy("photo-sharing-reconstruct");
  const out = join(dir, "index.html");
  const build = (...extra) => {
    const r = run("reconstruct/scripts/build.mjs", [dir, "--no-strict", ...extra]);
    assert.equal(r.status, 0, r.stderr);
    return readFileSync(out, "utf8");
  };
  assert.equal(accentOf(build()), "green");
  const design = join(dir, "design.md");
  writeFileSync(design, readFileSync(design, "utf8").replace(/^---\n/, "---\naccent: purple\n"));
  assert.equal(accentOf(build()), "purple");
  assert.equal(accentOf(build("--color", "red", "--out", out)), "red");
});

test("the schema lists the same accents", () => {
  const schema = JSON.parse(readFileSync(join(skills, "unfold", "assets", "blueprint.schema.json"), "utf8"));
  assert.deepEqual(schema.properties.accent.enum, ACCENT_NAMES);
});

test("the docs list every accent, and each skill's hint shows three", () => {
  const read = (p) => readFileSync(join(root, p), "utf8");
  const row = read("skills/unfold/references/blueprint-format.md").split("\n").find((l) => l.startsWith("| `accent` |"));
  for (const name of ACCENT_NAMES) {
    assert.ok(row.includes(`\`${name}\``), `blueprint-format.md has no ${name}`);
    assert.ok(read("README.md").includes(`\`${name}\``), `README.md has no ${name}`);
  }
  for (const skill of ["unfold", "preview", "reconstruct", "research"]) {
    const hint = /^argument-hint: .*\[--color ([^\]]+)\]/m.exec(read(`skills/${skill}/SKILL.md`));
    assert.equal(hint?.[1], "green|blue|red|…", skill);
  }
});

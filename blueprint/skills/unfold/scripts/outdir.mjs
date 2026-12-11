#!/usr/bin/env node
// Usage: node outdir.mjs <slug> [--dir <path>] [--list]
//
// Decides where the blueprint and page of one diagram go, creates the folder and
// prints JSON: { dir, blueprint, page, exists, from, others, migrated }.
//
// Order:
//   1. --dir <path>          the user named a folder: use it as it is.
//   2. an existing blueprint <base>/<slug>/blueprint.json, or the 0.1 default
//                            docs/architecture/<slug>/blueprint.json (a refresh).
//                            A model.json from before 0.10 counts, and is
//                            renamed to blueprint.json (listed in migrated).
//   3. $BLUEPRINT_DIR        a base folder. Relative paths start at the repo
//                            root. A base outside the repo gets a <repo>/ level
//                            so that diagrams of two repos don't mix.
//   4. <repo root>/.blueprint  the default. The folder ignores itself in git
//                            (a .gitignore with "*"), so nothing shows up in
//                            git status until the user picks a folder to commit.
//
// --list prints the diagrams that already exist under the base, to match a
// refresh request ("update the billing diagram") to a slug.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { hasBlueprint, migrateLegacy } from "./lib/set.mjs";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i < 0 ? undefined : args[i + 1];
};
const list = args.includes("--list");
const dirArg = flag("--dir");
const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--dir");
const rawSlug = positional[0];

if (!rawSlug && !list) {
  console.error("usage: node outdir.mjs <slug> [--dir <path>] [--list]");
  process.exit(2);
}

function repoRoot() {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return process.cwd();
  }
}

const expand = (p) => (p === "~" ? homedir() : p.startsWith("~/") ? join(homedir(), p.slice(2)) : p);
const inside = (child, parent) => {
  const r = relative(parent, child);
  return r === "" || (!r.startsWith("..") && !isAbsolute(r));
};
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "system";

const root = repoRoot();
const repo = slugify(basename(root));
const slug = rawSlug ? slugify(rawSlug) : null;

const defaultBase = join(root, ".blueprint");
let base = defaultBase;
let baseFrom = "default";
if (process.env.BLUEPRINT_DIR) {
  const b = resolve(root, expand(process.env.BLUEPRINT_DIR));
  base = inside(b, root) ? b : join(b, repo);
  baseFrom = "BLUEPRINT_DIR";
}

function titleOf(blueprintPath) {
  try {
    return JSON.parse(readFileSync(blueprintPath, "utf8")).title || "";
  } catch {
    return "";
  }
}

function diagramsIn(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && hasBlueprint(join(dir, d.name)))
    .map((d) => ({ slug: d.name, title: titleOf(join(dir, d.name, "blueprint.json")) || titleOf(join(dir, d.name, "model.json")), dir: join(dir, d.name) }));
}

const legacyBase = join(root, "docs", "architecture");
const others = [...diagramsIn(base), ...(base === legacyBase ? [] : diagramsIn(legacyBase))];

if (list) {
  console.log(JSON.stringify({ base, from: baseFrom, diagrams: others }, null, 2));
  process.exit(0);
}

let dir;
let from;
if (dirArg) {
  dir = resolve(process.cwd(), expand(dirArg));
  from = "--dir";
} else if (hasBlueprint(join(base, slug))) {
  dir = join(base, slug);
  from = "existing";
} else if (baseFrom === "default" && hasBlueprint(join(legacyBase, slug))) {
  dir = join(legacyBase, slug);
  from = "existing";
} else {
  dir = join(base, slug);
  from = baseFrom;
}

mkdirSync(dir, { recursive: true });
if (inside(dir, defaultBase)) {
  const ignore = join(defaultBase, ".gitignore");
  if (!existsSync(ignore)) writeFileSync(ignore, "# Created by blueprint. Set BLUEPRINT_DIR to keep diagrams in a folder you commit.\n*\n");
}

const migrated = migrateLegacy(dir);
const blueprint = join(dir, "blueprint.json");
console.log(JSON.stringify({
  dir,
  blueprint,
  page: join(dir, "index.html"),
  exists: existsSync(blueprint),
  from,
  others: others.filter((o) => o.dir !== dir).map((o) => o.slug),
  migrated,
}, null, 2));

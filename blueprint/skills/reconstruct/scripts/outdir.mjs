#!/usr/bin/env node
// Usage: node outdir.mjs <slug> [--dir <path>] [--list]
//
// Decides where a reconstruction design goes, creates the folder and prints
// JSON: { dir, design, chunks, scope, page, exists, from, others }.
//
// The folder is <base>/<slug>--reconstruct/, next to unfold's <base>/<slug>/,
// with the same base as unfold:
//   1. --dir <path>          the user named a folder: use it as it is.
//   2. an existing design    <base>/<slug>--reconstruct/design.md (a refresh).
//   3. $BLUEPRINT_DIR        a base folder. Relative paths start at the repo
//                            root. A base outside the repo gets a <repo>/ level.
//   4. <repo root>/.blueprint  the default, which ignores itself in git.
//
// --list prints the reconstructions that already exist under the base.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, relative, resolve } from "node:path";

const SUFFIX = "--reconstruct";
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
const defaultBase = join(root, ".blueprint");
let base = defaultBase;
let baseFrom = "default";
if (process.env.BLUEPRINT_DIR) {
  const b = resolve(root, expand(process.env.BLUEPRINT_DIR));
  base = inside(b, root) ? b : join(b, slugify(basename(root)));
  baseFrom = "BLUEPRINT_DIR";
}

function titleOf(designPath) {
  try {
    const m = /^title:\s*(.+)$/m.exec(readFileSync(designPath, "utf8").slice(0, 2000));
    return m ? m[1].trim().replace(/^(["'])(.*)\1$/, "$2") : "";
  } catch {
    return "";
  }
}

const existing = existsSync(base)
  ? readdirSync(base, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.endsWith(SUFFIX) && existsSync(join(base, d.name, "design.md")))
      .map((d) => ({ slug: d.name.slice(0, -SUFFIX.length), title: titleOf(join(base, d.name, "design.md")), dir: join(base, d.name) }))
  : [];

if (list) {
  console.log(JSON.stringify({ base, from: baseFrom, designs: existing }, null, 2));
  process.exit(0);
}

const slug = slugify(rawSlug);
let dir;
let from;
if (dirArg) {
  dir = resolve(process.cwd(), expand(dirArg));
  from = "--dir";
} else {
  dir = join(base, `${slug}${SUFFIX}`);
  from = existsSync(join(dir, "design.md")) ? "existing" : baseFrom;
}

mkdirSync(join(dir, "chunks"), { recursive: true });
if (inside(dir, defaultBase)) {
  const ignore = join(defaultBase, ".gitignore");
  if (!existsSync(ignore)) writeFileSync(ignore, "# Created by blueprint. Set BLUEPRINT_DIR to keep diagrams in a folder you commit.\n*\n");
}

const design = join(dir, "design.md");
console.log(JSON.stringify({
  dir,
  design,
  chunks: join(dir, "chunks"),
  scope: join(dir, "scope.json"),
  page: join(dir, "index.html"),
  exists: existsSync(design),
  from,
  others: existing.filter((o) => o.dir !== dir).map((o) => o.slug),
}, null, 2));

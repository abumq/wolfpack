#!/usr/bin/env node
// Usage: node outdir.mjs <slug> --ref <ref-slug> [--base-commit <sha>] [--head-commit <sha>] [--dir <path>]
//
// Decides where a comparison goes, creates the folder and prints JSON:
//   { dir, current, after, change, page, from, reuse, unfoldBlueprint, afterStale }
//
// The folder is <base>/<slug>--vs-<ref-slug>/, next to unfold's <base>/<slug>/,
// with the same base as unfold: --dir, else $BLUEPRINT_DIR, else
// <repo root>/.blueprint (which ignores itself in git). The current blueprint is
// current.json, not blueprint.json, so unfold's --list never shows a comparison.
//
// reuse:      "self"   current.json here was built at the baseline commit.
//             "unfold" unfold's <slug>/blueprint.json was built at the baseline
//                      commit: copy it to current.json.
//             null     research the baseline.
// afterStale: true when after.json is missing or was built at another head.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { migrateLegacy } from "../../unfold/scripts/lib/set.mjs";

const args = process.argv.slice(2);
const VALUED = ["--ref", "--base-commit", "--head-commit", "--dir"];
const flag = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const positional = args.filter((a, i) => !a.startsWith("--") && !VALUED.includes(args[i - 1]));
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const rawSlug = positional[0];
const ref = flag("--ref");
if (!rawSlug || !ref) {
  console.error("usage: node outdir.mjs <slug> --ref <ref-slug> [--base-commit <sha>] [--head-commit <sha>] [--dir <path>]");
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
const inside = (child, parent) => { const r = relative(parent, child); return r === "" || (!r.startsWith("..") && !isAbsolute(r)); };

const root = repoRoot();
const slug = slugify(rawSlug) || "system";
const defaultBase = join(root, ".blueprint");
let base = defaultBase;
let from = "default";
if (process.env.BLUEPRINT_DIR) {
  const b = resolve(root, expand(process.env.BLUEPRINT_DIR));
  base = inside(b, root) ? b : join(b, slugify(basename(root)));
  from = "BLUEPRINT_DIR";
}
let dir = join(base, `${slug}--vs-${slugify(ref) || "change"}`);
if (flag("--dir")) { dir = resolve(process.cwd(), expand(flag("--dir"))); from = "--dir"; }

mkdirSync(dir, { recursive: true });
if (inside(dir, defaultBase)) {
  const ignore = join(defaultBase, ".gitignore");
  if (!existsSync(ignore)) writeFileSync(ignore, "# Created by blueprint. Set BLUEPRINT_DIR to keep diagrams in a folder you commit.\n*\n");
}

const commitOf = (p) => { try { return String(JSON.parse(readFileSync(p, "utf8")).generated?.commit || ""); } catch { return ""; } };
const sameCommit = (a, b) => !!a && !!b && a.length >= 7 && b.length >= 7 && (a.startsWith(b) || b.startsWith(a));

const current = join(dir, "current.json");
const after = join(dir, "after.json");
const unfoldDirs = [join(base, slug), join(root, "docs", "architecture", slug)];
unfoldDirs.forEach(migrateLegacy);
const unfoldBlueprint = unfoldDirs.map((d) => join(d, "blueprint.json")).find(existsSync) || null;
const baseCommit = flag("--base-commit");
const headCommit = flag("--head-commit");
let reuse = null;
if (baseCommit && existsSync(current) && sameCommit(commitOf(current), baseCommit)) reuse = "self";
else if (baseCommit && unfoldBlueprint && sameCommit(commitOf(unfoldBlueprint), baseCommit)) reuse = "unfold";

console.log(JSON.stringify({
  dir,
  current,
  after,
  change: join(dir, "change.json"),
  page: join(dir, "index.html"),
  from,
  reuse,
  unfoldBlueprint,
  afterStale: !existsSync(after) || !headCommit || !sameCommit(commitOf(after), headCommit),
}, null, 2));

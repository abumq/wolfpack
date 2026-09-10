#!/usr/bin/env node
// Usage: node worktree.mjs add <commit>
//        node worktree.mjs remove <commit> | --all
//
// A detached, read-only-by-convention checkout of one commit, so the research
// reads the baseline or the change without touching the user's checkout,
// branch or uncommitted files. Worktrees live in the system temp folder:
//   <tmp>/blueprint-worktrees/<repo>-<short sha>
// `add` prints {path, commit}; it reuses a worktree that already exists.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

const [cmd, ref] = process.argv.slice(2);
if (!["add", "remove"].includes(cmd) || !ref) {
  console.error("usage: node worktree.mjs add <commit> | remove <commit> | remove --all");
  process.exit(2);
}
const git = (...a) => execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const fail = (m) => { console.error(`error: ${m}`); process.exit(1); };

let root;
try { root = git("rev-parse", "--show-toplevel"); } catch { fail("not inside a git repository"); }
const repo = basename(root).toLowerCase().replace(/[^a-z0-9]+/g, "-");
const home = join(tmpdir(), "blueprint-worktrees");
const pathFor = (sha) => join(home, `${repo}-${sha.slice(0, 12)}`);

if (cmd === "add") {
  let sha;
  try { sha = git("rev-parse", "--verify", `${ref}^{commit}`); } catch { fail(`"${ref}" is not a commit`); }
  const path = pathFor(sha);
  if (!existsSync(path)) {
    mkdirSync(home, { recursive: true });
    try { git("worktree", "prune"); git("worktree", "add", "--detach", "--quiet", path, sha); } catch (e) { fail(String(e.stderr || e.message).trim()); }
  }
  console.log(JSON.stringify({ path, commit: sha }, null, 2));
} else {
  const targets = ref === "--all"
    ? (existsSync(home) ? readdirSync(home).filter((d) => d.startsWith(repo + "-")).map((d) => join(home, d)) : [])
    : [pathFor((() => { try { return git("rev-parse", "--verify", `${ref}^{commit}`); } catch { return ref; } })())];
  targets.forEach((p) => {
    if (!existsSync(p)) return;
    try { git("worktree", "remove", "--force", p); } catch (e) { console.error(`warning: ${String(e.stderr || e.message).trim()}`); }
  });
  try { git("worktree", "prune"); } catch { /* nothing to prune */ }
  console.log(JSON.stringify({ removed: targets.filter((p) => !existsSync(p)) }, null, 2));
}

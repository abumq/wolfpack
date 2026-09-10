#!/usr/bin/env node
// Usage: node resolve.mjs --against <PR | commit | branch> [--base <ref>] [--no-fetch]
//
// Works out what to compare and prints JSON:
//   { kind, against, label, refSlug, head, headCommit, base, baseCommit,
//     mergeBase, title?, url?, files: [{path, status, adds, dels}], merged, notes }
// or { needsBase: true, candidates: [...] } when the base branch can't be found.
//
// --against
//   PR:     a GitHub PR URL, #123, pr:123 or 123. Needs the gh CLI.
//   branch: a local branch, else origin/<name>.
//   commit: anything git rev-parse takes.
// The base ("Current"):
//   --base <ref>              used as given (HEAD = the current checkout's last commit).
//   a PR, or a branch with a PR  the PR's base branch, so a stacked PR compares
//                             against the branch it sits on.
//   otherwise                 the remote's default branch (origin/HEAD).
// The change is everything from the merge base of the two up to the head.

import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.findIndex((a) => a === name || a.startsWith(name + "="));
  if (i < 0) return undefined;
  return args[i].includes("=") ? args[i].slice(args[i].indexOf("=") + 1) : args[i + 1];
};
const against = flag("--against");
const baseArg = flag("--base");
const fetch = !args.includes("--no-fetch");
if (!against) {
  console.error("usage: node resolve.mjs --against <PR | commit | branch> [--base <ref>] [--no-fetch]");
  process.exit(2);
}

const notes = [];
function git(...a) {
  return execFileSync("git", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}
function tryGit(...a) {
  try { return git(...a); } catch { return null; }
}
function gh(...a) {
  return execFileSync("gh", a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}
function fail(msg) {
  console.error(`error: ${msg}`);
  process.exit(1);
}
const commitOf = (ref) => tryGit("rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
const hasRemote = () => (tryGit("remote") || "").split("\n").includes("origin");
function fetchRef(...refspec) {
  if (!fetch || !hasRemote()) return false;
  try { git("fetch", "--quiet", "origin", ...refspec); return true; } catch (e) {
    notes.push(`git fetch origin ${refspec.join(" ")} failed; using the local copy (${String(e.stderr || e.message).trim().split("\n")[0]})`);
    return false;
  }
}
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

if (tryGit("rev-parse", "--is-inside-work-tree") !== "true") fail("not inside a git repository");

// ---------- the change ----------
let kind, head, headCommit, title, url, label, refSlug, prBase;
const prNum = (() => {
  const m = /^(?:#|pr:)?(\d+)$/i.exec(against) || /\/pull\/(\d+)(?:[/?#].*)?$/.exec(against);
  return m ? m[1] : null;
})();

if (prNum && (!/^\d+$/.test(against) || !commitOf(against))) {
  kind = "pr";
  let pr;
  try {
    pr = JSON.parse(gh("pr", "view", against.startsWith("http") ? against : prNum, "--json", "number,title,url,baseRefName,headRefName,headRefOid"));
  } catch (e) {
    fail(`could not read PR ${against} with gh: ${String(e.stderr || e.message).trim().split("\n")[0]}. Install gh and run "gh auth login", or pass the PR's branch or commit instead`);
  }
  fetchRef(`pull/${pr.number}/head`);
  headCommit = commitOf(pr.headRefOid) || (fetch && hasRemote() ? commitOf("FETCH_HEAD") : null);
  if (!headCommit) fail(`PR #${pr.number}'s head ${pr.headRefOid} is not in this clone; run git fetch origin pull/${pr.number}/head`);
  head = pr.headRefName;
  title = pr.title;
  url = pr.url;
  prBase = pr.baseRefName;
  label = `PR #${pr.number}`;
  refSlug = `pr-${pr.number}`;
} else {
  const local = tryGit("show-ref", "--verify", "--quiet", `refs/heads/${against}`) !== null;
  const remote = !local && tryGit("show-ref", "--verify", "--quiet", `refs/remotes/origin/${against}`) !== null;
  if (local || remote || (!commitOf(against) && fetchRef(against) && commitOf(`origin/${against}`))) {
    kind = "branch";
    head = local ? against : `origin/${against}`;
    headCommit = commitOf(head);
    label = against;
    refSlug = slugify(against);
    // A branch with an open PR compares against the PR's base: that is what
    // makes a stacked branch compare against the branch it sits on.
    try {
      const pr = JSON.parse(gh("pr", "view", against, "--json", "number,title,url,baseRefName,state"));
      if (pr && pr.state === "OPEN") {
        prBase = pr.baseRefName; title = pr.title; url = pr.url;
        label = `${against} (PR #${pr.number})`;
      }
    } catch { /* no gh, or no PR for this branch */ }
  } else if (commitOf(against)) {
    kind = "commit";
    headCommit = commitOf(against);
    head = headCommit;
    label = headCommit.slice(0, 7);
    refSlug = headCommit.slice(0, 7);
    title = tryGit("log", "-1", "--format=%s", headCommit) || undefined;
  } else {
    fail(`"${against}" is not a PR, a branch (local or origin/${against}) or a commit`);
  }
}

// ---------- the base ----------
let base;
if (baseArg) {
  base = baseArg;
  if (!commitOf(base) && fetchRef(base) && commitOf(`origin/${base}`)) base = `origin/${base}`;
  if (!commitOf(base)) fail(`--base "${baseArg}" is not a branch or commit`);
} else if (prBase) {
  fetchRef(prBase);
  base = commitOf(`origin/${prBase}`) ? `origin/${prBase}` : prBase;
  if (!commitOf(base)) fail(`the PR's base branch "${prBase}" is not in this clone; run git fetch origin ${prBase}`);
} else {
  const def = tryGit("symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD");
  if (!def) {
    const candidates = ["develop", "main", "master"].filter((b) => commitOf(`origin/${b}`) || commitOf(b));
    console.log(JSON.stringify({ needsBase: true, candidates, hint: "origin/HEAD is not set. Ask which branch the change merges into, then pass --base <branch>. (git remote set-head origin --auto sets it.)" }, null, 2));
    process.exit(0);
  }
  fetchRef(def.replace(/^origin\//, ""));
  base = def;
}
const baseCommit = commitOf(base);

const mergeBase = tryGit("merge-base", baseCommit, headCommit);
if (!mergeBase) fail(`${base} and ${label} have no common history`);

const numstat = new Map();
(tryGit("diff", "--numstat", "-M", mergeBase, headCommit) || "").split("\n").filter(Boolean).forEach((l) => {
  const [adds, dels, ...p] = l.split("\t");
  const path = p.join("\t").replace(/^(.*)\{(.*) => (.*)\}(.*)$/, "$1$3$4").replace(/^.* => /, "");
  numstat.set(path, { adds: adds === "-" ? null : +adds, dels: dels === "-" ? null : +dels });
});
const files = (tryGit("diff", "--name-status", "-M", mergeBase, headCommit) || "").split("\n").filter(Boolean).map((l) => {
  const [st, a, b] = l.split("\t");
  const path = b || a;
  return { path, status: st[0], ...(b ? { from: a } : {}), ...(numstat.get(path) || {}) };
});

console.log(JSON.stringify({
  kind,
  against,
  label,
  refSlug,
  title,
  url,
  head,
  headCommit,
  base,
  baseCommit,
  mergeBase,
  merged: mergeBase === headCommit,
  files,
  notes,
}, null, 2));

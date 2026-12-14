---
name: preview
description: Show what a change (a GitHub PR, a branch or a commit) does to how a system works, as one interactive HTML guide with Current, After and After + marks views of the architecture map, flows, decisions and failure modes. Use when asked what a PR changes in a system, to review a change at the architecture level, or to compare a system before and after a merge.
argument-hint: "<what to explain> --against=<PR | branch | commit> [--base <ref>] [--depth summary|full] [--color green|blue|red|…] [--out <folder>]"
---

# What a change does to a system

Build one guide of a system, the way the `unfold` skill does, then a small second pass with a change applied. The page gets a control in the header: **Current** (the system on the base branch), **After** (the system once the change is merged) and **After + marks** (After, with new, changed and removed parts marked and a "What this change does" overview).

You write blueprints (JSON); the scripts compare and render them. You never hand-write the HTML. This skill uses `unfold`'s blueprint format, checker and renderer as they are.

Request: `$ARGUMENTS`

## Files

- `../unfold/SKILL.md` and `../unfold/references/`: how to research a system and write a blueprint. You follow them for the Current blueprint.
- `references/after-pass.md`: how to write the After blueprint from a diff. Read it before phase 4.
- `references/change-format.md`: `change.json`, how the comparison works, what the build checks.
- `scripts/resolve.mjs --against <x> [--base <ref>]`: what to compare. Prints refs, commits, the merge base and the changed files.
- `scripts/outdir.mjs <slug> --ref <ref-slug> --base-commit <sha> --head-commit <sha> [--dir <folder>]`: where the files go, and what can be reused.
- `scripts/worktree.mjs add <commit>` / `remove <commit>`: a checkout of one commit in a temp folder.
- `scripts/build.mjs <dir> [--color <name>] [--no-strict]`: validates `current.json` and `after.json`, compares them, writes `index.html`. The accent comes from `--color`, else `current.json`'s `accent`.

Run scripts with `node` 18 or later, by absolute path, from inside the user's repository (they use the current directory's git repo). If `node` is missing, say the skill needs Node 18+ and stop.

## Phase 0: Scope and what to compare

1. **Subject, audience, slug, design document**: as unfold's phase 0. The session title is `Blueprint preview: <subject> vs <ref>`, at most 60 characters; set it if you have a tool for that.
   Depth is `summary` unless the user passes `--depth full`: don't apply unfold's size rule or ask about depth, since a big design document doesn't make the change big. A reused unfold blueprint keeps its own depth.
2. **The change.** `--against` is required. It can be a GitHub PR (URL, `#123`, `123`), a branch or a commit. Without it, ask for it; if the user only wants the system explained, use `blueprint:unfold` instead.
3. **Resolve.** Run `resolve.mjs --against <x>`, plus `--base <ref>` when the user gave one.
   - The baseline ("Current") is `--base` if given; else the PR's base branch (for a PR, or a branch with an open PR, so a stacked PR compares against its parent branch); else the remote's default branch. It is always a commit: uncommitted changes never count.
   - The change is everything from the merge base up to the head: for a commit, that commit and the commits before it that are not on the base.
   - `needsBase: true`: ask which branch the change merges into, offering the `candidates`, then run it again with `--base`.
   - An error about `gh`: tell the user what it says (install `gh`, `gh auth login`) and offer to use the PR's branch or commit instead.
   - `merged: true`: the base already has the change. Say so and stop, unless the user picked the base on purpose.
   - Read `notes`: a failed fetch means the comparison uses local refs; mention it at the end.
4. **Accent colour.** `green` (the default), `blue`, `red`, `purple`, `pink`, `orange`, `teal`, `indigo` or `gray`. Take it from `--color <name>`, `color=<name>` or plain words in the request ("in purple", "blue accent"). For a colour outside the nine, use the nearest one and say so at the end (navy → indigo, cyan → teal, yellow or amber → orange, black or silver → gray); with no colour named, leave it out. Set it as `accent` in both `current.json` and `after.json`, so the accent is not part of the change. A reused blueprint keeps its own `accent` unless the request names one.
5. **Folder.** Run `outdir.mjs <slug> --ref <refSlug> --base-commit <baseCommit> --head-commit <headCommit>`, plus `--dir` only when the user named a folder. Don't pick a folder yourself.

## Phase 1: Current

Decide from `reuse`:

- `"self"`: `current.json` in the folder is already at the baseline commit. Keep it.
- `"unfold"`: unfold's guide for this subject is at the baseline commit. Copy `unfoldBlueprint` to `current`.
- `null`: research the baseline. Run `worktree.mjs add <baseCommit>` and follow unfold's phases 1 to 5 (read `../unfold/SKILL.md`) against that worktree's `path`, not the user's checkout. Write the blueprint to `current`. Set `generated.commit` to the baseline commit and `generated.branch` to the base. Cite paths relative to the repository root, not the worktree folder. Build it with `../unfold/scripts/build.mjs <current> <dir>/current-check.html` until it has no errors or layout warnings, then delete `current-check.html`.

## Phase 2: Which files matter

If `afterStale` is false, `after.json` is already at the head: go to phase 5.

From `resolve`'s `files`, pick the files that touch the subject, as `references/after-pass.md` says: files the blueprint cites, files in the same packages and folders, and new files whose names, tables, routes, topics, jobs or environment variables match the blueprint's. Note the rest as unrelated.

No file touches the subject: copy `current` to `after`, set its `generated.commit` to the head, write `change.json` with a one-line summary that says the change doesn't affect the subject, and go to phase 5. The page then shows the control disabled.

## Phase 3: After

Run `worktree.mjs add <headCommit>`. Copy `current` to `after`. Read the diff of the relevant files (`git diff <mergeBase> <headCommit> -- <files>`), then read whatever else in the head worktree you need to understand it. Update `after` following `references/after-pass.md`:

- Change only what the diff changes. Keep the ids, cells and wording of everything else, so the comparison shows only real differences.
- A new part gets a new id and a free cell. Never a cell that a removed part used, and never the id of a removed part.
- Cite head files and lines. Set `generated.commit` to the head commit.
- Same rules as unfold: no invented numbers, reasons or failure behaviour; mark what you could not confirm `"inferred": true`; no secrets.

Then write `change.json` (`references/change-format.md`): `label` and `title` from `resolve`, `url` for a PR, `base`, `baseCommit`, `headCommit`, `mergeBase`, a `summary` of what the change does to the system in 1 or 2 sentences, and 2 to 4 `points` a reviewer must know, such as a new failure mode or a removed guarantee.

## Phase 4: Build and fix

```bash
node <skill-dir>/scripts/build.mjs <dir> --no-strict
```

- **Errors** in either blueprint or `change.json` stop the build. Fix them.
- **Layout warnings** in `after.json` or the marked view: fix them as unfold's phase 4 says, in `after.json`. Prefer moving the new part to moving an unchanged one.
- **"moved to another cell"**: put the unchanged part back where it was; moving it makes the views jump.
- **"can't be shown"**: a new part sits where a removed part was, so the marked view can't draw the removed one. Move the new part.
- **"was a X and is now a Y"**: if it is a different part, give it a new id.

At most 5 rounds; list what remains in your final message. The last lines say how many parts were added, changed and removed, or that there is no difference.

If you have a browser or preview tool, open the page with `?view=marked`, then one changed flow step, one changed part and the overview. Fix what looks wrong in the blueprints, not in the HTML.

## Phase 5: Check and deliver

Read the marked view as a reviewer would. It is done when a reader can answer, from the page: what does the change add, remove and change in the system; which flows behave differently, and at which step; what new failure modes, limits or decisions come with it; where in the change to start reading.

Then:

1. Remove the worktrees: `worktree.mjs remove <baseCommit>` and `worktree.mjs remove <headCommit>`. Do this also when you stop early.
2. Write the final message in this order:
   - **The page**, as a clickable link to the file: `[index.html](<absolute path of page>)`, using the `page` path from `outdir.mjs` exactly. Never only the folder, and never a path relative to a worktree.
   - **A 3-line summary**: what the change does to the system, the flows it touches, and anything inferred or unrelated.
   - **What was compared**: the change (`label`, head commit) against the base (branch and commit), and whether Current was reused or researched.
   - **The views**: the control under the subtitle, or `?view=after` and `?view=marked` on the page URL.
   - **Where the files are**: the folder (`<slug>--vs-<ref>`) and why, as in step 3 of unfold's phase 6. Plain `unfold` never reads or lists it.
3. **End with two next steps**, opening the page first:
   - **Open locally** (the primary step): open the page in the user's browser. On a yes, run `open <page>` on macOS, `xdg-open <page>` on Linux or `start "" "<page>"` on Windows. With a tool that opens or previews a local file, use that instead.
   - **Publish** (the secondary step), only when a tool to publish an artifact or page is available. Don't publish without a yes: a diagram can expose internal architecture. The view control reloads the page with `?view=`; if the host drops the query, the page shows Current.

   Where you can offer choices as buttons or a question with options, offer "Open locally" first, marked as recommended, and "Publish" second. Otherwise end the message with one line that offers both, opening locally first. Leave out Publish when there is no publishing tool.

## Re-runs

Run phase 0 again. With the same baseline commit, `reuse` is `"self"` and only the After pass runs again when the head moved (`afterStale`). A new baseline commit means a new Current: refresh it the way unfold refreshes a blueprint (`git diff <old commit>..<new commit>` on the cited files), not from scratch.

## Rules

- **Don't edit unfold.** Use its scripts and references as they are.
- **Never touch the user's checkout.** Read the baseline and the head from worktrees; don't switch branches, stash or reset.
- **Same content rules as unfold:** accuracy first, no secrets, edit the blueprints not the HTML, use the scripts for the folder.
- **Leave `runs` in `change.json` alone.** The plugin's hook writes what each run used there; keep it when you rewrite the file.

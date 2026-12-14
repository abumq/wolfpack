---
name: reconstruct
description: Reverse-engineer an existing system into a detailed technical design (Markdown and an HTML page) that a coding agent can rebuild it from, split into ordered build chunks with acceptance checks. Sizes the system first, lets the user pick subsystems of a huge one, and pushes back on one too big to reconstruct. Use when asked to reconstruct, reverse-engineer, document for a rebuild, port or rewrite a system, or to write the design of a system that has none.
argument-hint: "<system to reconstruct> [design doc] [--include a,b] [--exclude c] [--target same-stack|portable] [--color green|blue|red|…] [--out <folder>]"
---

# Reconstruct a system

Analyse an existing system and write the technical design that would let a coding agent **build it again** with no access to the original code: the data model, interfaces, rules, flows, platform contracts, failure handling and the reasons behind them, then a build plan cut into ordered chunks, each with its acceptance checks.

You write Markdown (`design.md` and `chunks/NN-<slug>.md`). The bundled scripts size the system, check the design and render it into one HTML page. You never hand-write the HTML. Write diagrams as ```` ```mermaid ```` blocks: the page draws them, loading Mermaid from jsDelivr when it is opened locally.

Request: `$ARGUMENTS`

## What this can and can't recover

Be honest about it in the design. The code holds **what** the system does and **how**, so those can be complete. It holds only part of **why** (comments, history, PRs and docs fill some gaps), and none of what lives outside the repository (production config, quotas, traffic, infra in other repos). The design marks each fact that isn't confirmed in the code `[inferred]` or `[unknown]`, lists each unknown as an open question with a default, and flags accidental behaviour as `[quirk]` so the builder doesn't copy a bug by mistake.

## Files in this skill

- `references/design-format.md`: the format of `design.md` and the chunks, and what the checker enforces. Read it before phase 4.
- `references/extraction.md`: what to take from the code, and the sub-agent brief. Read it before phase 3.
- `references/fidelity-check.md`: the blind-reader check. Read it before phase 6.
- `../unfold/references/discovery.md`: where to look in a codebase, by stack.
- `scripts/outdir.mjs <slug> [--dir <folder>] [--list]`: where the files go.
- `scripts/scope.mjs measure <scope.json>` and `scope.mjs select <scope.json> [--include a,b] [--exclude c] [--all]`: size, tier and subsystem selection.
- `scripts/build.mjs <dir> [--color <name>] [--no-strict]`: checks, then renders `index.html`; `--color` overrides `accent:` in the front matter. `scripts/validate.mjs <dir>`: checks only.
- `assets/template.html`: the page.

Run scripts with `node` 18 or later, by absolute path, from inside the user's repository. If `node` is missing, say the skill needs Node 18+ and stop.

## Phase 0: Request and folder

1. **Subject.** The system, service or area to reconstruct, and the repository paths it lives in. When the subject is the whole repository, its path is `.`.
2. **Target.** `--target same-stack` (default): the rebuild uses the same languages and the same platform, so platform pieces are named for reuse. `--target portable`: the rebuild may use another stack, so every platform piece is written as an interface to implement. Use `portable` when the request mentions porting, a rewrite in another language, or leaving the platform.
3. **Design document.** A path, URL or artifact link in the request is a starting point, as in unfold's phase 1. The code wins where they disagree.
4. **Subsystem flags.** `--include a,b` or `--exclude c` in the request settle the selection in phase 1 with no question.
5. **Accent colour.** `green` (the default), `blue`, `red`, `purple`, `pink`, `orange`, `teal`, `indigo` or `gray`. Take it from `--color <name>`, `color=<name>` or plain words in the request ("in purple", "blue accent"). For a colour outside the nine, use the nearest one and say so at the end (navy → indigo, cyan → teal, yellow or amber → orange, black or silver → gray); with no colour named, leave it out. Write it as `accent:` in `design.md`'s front matter, so a rebuild keeps it. A refresh keeps it unless the request names a new one.
6. **Slug** in kebab case, and the **session title** `Blueprint reconstruct: <subject in 2 to 6 words>`, at most 60 characters. If you have a tool that sets the session title, call it now.

Ask at most 3 questions, only when the subject or its paths are unclear, and offer defaults. If you can't ask, choose the defaults and list them at the end.

Run `node <skill-dir>/scripts/outdir.mjs <slug>` (add `--dir` only when the user named a folder). It prints `dir`, `design`, `chunks`, `scope`, `page`, `exists` and `from`. If `exists` is true this is a **refresh**: read `design.md` and `scope.json`, find what changed (`git diff <commit>..HEAD --stat -- <paths>`), update only the affected sections and chunks, keep the decision ids, and set the new commit and date.

## Phase 1: Size and scope

Write `scope.json` at the `scope` path:

```json
{ "subject": "Billing", "paths": ["services/billing", "db/migrations/billing"] }
```

Run `node <skill-dir>/scripts/scope.mjs measure <scope.json>`. It counts non-blank lines of hand-written source (tests apart; generated, vendored and minified files skipped) and prints an `action`:

| Tier | Source lines | `action` | What you do |
|---|---|---|---|
| small | up to 60k | `design-all` | One design covers the whole subject. Go to phase 2. |
| huge | 60k to 600k | `list-subsystems`, then `choose-subsystems` | Let the user pick subsystems (below). |
| humongous | over 600k, or more than 16 subsystems | `push-back` (exit code 3) | Stop. Push back (below). |

### Huge: list the subsystems

On `list-subsystems`, find the system's big parts: deployables, bounded contexts, product areas, or top-level packages that change together. Between 2 and 16 of them, each a unit someone would plausibly rebuild on its own. Add them to `scope.json`:

```json
"subsystems": [
  { "id": "invoicing", "title": "Invoicing", "summary": "Turns usage into monthly invoices and PDFs.", "paths": ["services/billing/invoicing"] }
]
```

Shared code that every subsystem uses is not a subsystem: it becomes a platform contract. Run `measure` again. It measures each subsystem and prints `choose-subsystems` with the list, the line counts, the default selection and `questions` (the subsystems in groups of at most 4).

### Huge: let the user choose

The default depends on how many subsystems there are:

- **4 or fewer: all are selected.** Show them with their sizes and ask one question: "Design all N: <titles>?" with the choices "Yes, all N" (first, recommended) and "Exclude some". On "Exclude some", ask which to include, as one multi-select question.
- **More than 4: none is selected, and the user must select at least one.** Ask one multi-select question per group in `questions` (at most 4 questions in one ask, so at most 16 subsystems), each option a subsystem with its summary and size. Say that nothing is selected yet. If the user selects none, say at least one is needed and ask again.
- **Flags given:** `--include` or `--exclude` in the request is the choice; don't ask.
- **With no tool to ask questions,** show the list as a checklist (`[x]` for selected, `[ ]` for not) and ask the user to reply with the ids to include. In a run with no one to ask, use all of them when there are 4 or fewer; with more, stop and list the ids, and say to run again with `--include <ids>`.

Then run `scope.mjs select <scope.json> --include <ids>` (or `--exclude <ids>`, or `--all`). It checks the ids and that at least one is selected. If the selection is over 150k source lines it prints `push-back` (exit code 3): ask the user to select fewer, and say which are the largest.

Excluded subsystems are out of the design, but where an included one calls an excluded one, that call is a platform contract.

### Humongous: push back

Don't reconstruct, and don't quietly pick a part yourself. Tell the user, in a short message:

- the size (source lines, files, the main languages) and the limit;
- that a design that size can't be held, checked or built from as one piece;
- the `largest` folders from the output, with their sizes, as candidate scopes;
- how to run it again: the `reconstruct` skill with a narrower subject, for example `/blueprint:reconstruct <area>` in Claude Code.

Then stop.

## Phase 2: Design documents and history

If the user gave a design document, read it first and draft the components, data, flows and decisions from it; phase 3 then checks and completes it. Also look for ADRs, design docs and READMEs inside the subject's paths. Note each reason they give: these become `evidenced` decisions.

## Phase 3: Extract

Read `references/extraction.md` and follow it, with `../unfold/references/discovery.md` for where to look.

- **Small subject:** extract it yourself, or with up to 4 parallel sub-agents by area (data, interfaces, async work, platform and config).
- **Huge, several subsystems selected:** one sub-agent per selected subsystem (at most 6 at once), each with the brief in `references/extraction.md`, then one more pass yourself over how the subsystems connect.

Record every fact as `fact | file:line`. A fact without a reference is `[inferred]` or `[unknown]`.

## Phase 4: Write the design

Read `references/design-format.md`. Write `design.md` with the front matter (`commit` from `scope.json`; `tier`; `target`; `included` and `excluded` for a huge system; `repo_url` when the repository has a web URL, from `git remote get-url origin` turned into `https://…`), then every section in order.

Write for a builder who can't see the code:

- Exact names and shapes: tables with every column and type, endpoints with every field and status code, topics with their payloads.
- Rules in the order the code applies them, with the edge cases the tests cover.
- Every number with its source.
- Platform contracts as interfaces: what is called, what comes back, what can go wrong.
- Decisions with `Why:` and `Evidence:`; never invent a reason without `[inferred]`.
- Quirks flagged, with a keep-or-fix recommendation.
- No secrets, tokens, customer data or personal data, even when they are in the code.

## Phase 5: Cut the build plan

Cut the work into chunks of at most ~3,000 lines each (code and tests), in dependency order: data model and contracts first, then the write path, read paths, async work, UI and operations. Each chunk builds, runs and is tested on its own, stubbing what a later chunk builds. Take the acceptance checks from the original tests where they exist, and cite them. A small subject under ~3,000 lines can be one chunk.

Write `chunks/NN-<slug>.md`, link each one from `## Build plan`, and put the total in `## Estimate`.

## Phase 6: Build, check fidelity, fix

```bash
node <skill-dir>/scripts/build.mjs <dir> --no-strict
```

- **Errors** stop the build: fix and run again.
- **Warnings** make the design harder to build from: fix them. **Secret warnings**: remove the value.
- **Hints**: fill the gaps the code can answer; don't invent content to silence one.

Then read `references/fidelity-check.md` and run the blind-reader check: a sub-agent that sees only the design answers questions whose answers you took from the code. Fix every miss and every wrong answer, and build again.

If you have a browser or preview tool, open the page and look at the header, one decision, one chunk and a table.

## Phase 7: Deliver

1. **The page**, as a clickable link: `[index.html](<page path>)`, and the design: `[design.md](<design path>)`.
2. **A short summary:** what is covered (and, for a huge system, what was excluded), the number of chunks and the total estimate, the counts of inferred and unknown facts, the fidelity score, and the open questions that matter most.
3. **How to build from it:** give a coding agent `design.md` and one chunk at a time, in order, and check each chunk's acceptance list before the next.
4. **Where the files are and why** (`from` of phase 0). For the default folder, add that it is ignored by git and that `BLUEPRINT_DIR` keeps designs in a committed folder.
5. **End with two next steps:** open the page locally (first, recommended: `open <page>` on macOS, `xdg-open` on Linux, `start "" "<page>"` on Windows, or a tool that opens local files), and publish it (second, only when a publishing tool is available, and never without a yes: a design exposes internal architecture).

## Rules

- **Accuracy over completeness.** Every fact needs a source, or a marker. Never invent a reason, a number or a failure behaviour.
- **No secrets.** Names of environment variables and secrets are fine; values never.
- **Edit the Markdown, not the HTML.** The page is rebuilt from it.
- **Don't choose the folder yourself.** Use `scripts/outdir.mjs`.
- **Respect the size limits.** Don't work around a push back by quietly shrinking the subject: the user chooses the scope.

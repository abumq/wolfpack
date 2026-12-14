---
name: unfold
description: Explain how a software system works as one interactive HTML guide, with an architecture map, step-by-step flows, design decisions and failure modes. A big system gets an overview page and one linked page per module. Use when asked to explain a system, feature or codebase, onboard someone onto an area, or draw an architecture diagram. Optionally takes a design document to start from.
argument-hint: "<what to explain> [design doc: path, URL or artifact link] [--depth summary|full] [--color green|blue|red|…] [--out <folder>]"
---

# Unfold a system

Build one interactive guide that explains how a system works: the moving parts, the data stores and tables, the flows between them step by step, why it is built this way, and what happens when a part fails.

You write a **blueprint** (JSON). The bundled script validates it and renders it into a self-contained HTML page. You never hand-write the HTML: the renderer handles layout, edge routing, the sequence view, animation, panels, search and themes.

Request: `$ARGUMENTS`

## Files in this skill

- `references/blueprint-format.md`: the blueprint format. Read it before you write the blueprint.
- `references/discovery.md`: where to look in a codebase, by stack. Read it before phase 2.
- `references/full-depth.md`: how to cover a large design document in full. Read it only at full depth.
- `scripts/outdir.mjs <slug> [--dir <folder>] [--list]`: decides where the files go and creates the folder.
- `scripts/size.mjs <path>...`: counts the subject's source lines and says whether one page explains it or the guide splits into modules.
- `scripts/build.mjs <blueprint.json> <out.html> [--color <name>] [--no-strict]`: validates, then renders. Warnings fail the build unless `--no-strict`. For a guide split into modules, builds every page of it. `--color` overrides the blueprint's `accent`.
- `scripts/validate.mjs <blueprint.json> [--no-strict]`: validates only.
- `assets/`: the renderer (`template.html`, `layout.js`) and `blueprint.schema.json`.

Run scripts with `node` (version 18 or later) from this skill's directory, or pass absolute paths. If `node` is missing, tell the user that the skill needs Node 18+ and stop.

## Phase 0: Scope and output folder

Work out from the request:

1. **Subject.** Which system, feature or flow. "How does billing work" is a subject. "The repo" is too wide unless the repo is small.
2. **Audience.** Default: engineers new to this area. For a non-technical audience, use plain words, fewer file references, and leave out numbers that only matter to engineers.
3. **Design document.** A path, URL or artifact link in the request is the design source. A link to a hosted page you can read with a fetch or artifact tool counts.
4. **Slug.** The subject in kebab case, for example `photo-uploads`.
5. **Depth.** `summary` (the default) explains the main parts, flows and decisions. `full` covers everything the design document names. Use `full` when the user passes `--depth full`, asks for "everything", "in depth" or "every decision", or the design document is over about 800 KB (check its size without reading it: `wc -c`, or the line count a read tool reports). For a document of 100 to 800 KB, ask which depth to use, with summary as the default.
6. **Layout.** One page, or an overview and one page per module. Once you know the subject's folders (a quick look at the tree is enough), run `node <skill-dir>/scripts/size.mjs <path>...` from the repository, with repo-relative paths. `layout: "single"` (up to 60k source lines, most requests) means one page, as below. `layout: "modules"` means follow "Modules: a big system" below as well. Also split when the user asks for modules, or when the map needs more than 16 nodes at summary depth.
7. **Accent colour.** `green` (the default), `blue`, `red`, `purple`, `pink`, `orange`, `teal`, `indigo` or `gray`. Take it from `--color <name>`, `color=<name>` or plain words in the request ("in purple", "blue accent"). For a colour outside the nine, use the nearest one and say so at the end (navy → indigo, cyan → teal, yellow or amber → orange, black or silver → gray); with no colour named, leave it out. Set it as `accent` in the blueprint (the overview blueprint for a guide split into modules), so a rebuild keeps it. On a refresh, keep the blueprint's `accent` unless the request names a new one.
8. **Session title.** `Blueprint: <summary>`, where the summary names the subject in 2 to 6 words, at most 60 characters, for example `Blueprint: Photo uploads and thumbnails`. If you have a tool that sets the session title, call it now with this title, and again if the subject changes after the user answers your questions. Without such a tool, the plugin's hook has already set a title from the request text; don't ask the user to rename the session.

Ask the user only when the subject or the depth is unclear. Ask at most 3 questions in one message, and offer defaults. In the same message, if the user gave no design document, ask whether one exists: it saves tokens. If you can't ask (non-interactive run), choose the defaults and list them in the final message.

**Output folder.** Don't pick the folder yourself. Run:

```bash
node <skill-dir>/scripts/outdir.mjs <slug>                 # the default rules
node <skill-dir>/scripts/outdir.mjs <slug> --dir <folder>  # the user named a folder
```

It prints `dir`, `blueprint`, `page`, `exists` and `from`. Use `--dir` only when the user named a folder ("save it in docs/arch", `--out ~/notes/billing`). Otherwise the script decides, in this order: an existing blueprint for this slug (a refresh), then the `BLUEPRINT_DIR` environment variable, then `.blueprint/<slug>/` at the repo root. The default folder ignores itself in git, so it adds nothing to `git status`. To find an earlier diagram when the user names it loosely ("update the billing one"), run it with `--list`.

For a guide split into modules, the folder is the overview's, and each module's blueprint goes in `modules/<id>/blueprint.json` under it.

If `exists` is true, this is a **refresh**: load the blueprint, find what changed (`git diff <generated.commit>..HEAD -- <the cited files>`), update only what changed, and keep the layout positions. A blueprint with `generated.evidence: "public-sources"` has no commit: `blueprint:research` refreshes it from newer sources instead.

## Modules: a big system

When phase 0 chose modules, the guide is an overview page and one page per module, linked by a sidebar. Each page is a normal blueprint at the usual summary sizes; the split is what lets a big system keep them. The format is in `references/blueprint-format.md`, under "modules".

1. **Pick the modules.** Start from `largest` in the `size.mjs` output, the deployables and the product areas. A module is a part a reader would learn on its own: a service, a bounded context, or a group of jobs that change together. 2 to 16 of them, each with an id, a title, a one-line summary and its paths. Shared code that every module uses is not a module: it shows as a shared node. Assign each path by what it does, not by its folder or name: read its entry point and its callers, and put it in the module whose summary covers that behaviour. For example, a webhook that approves an app goes with apps, even when it sits in the same folder as the jobs code. A path that no module's summary covers is left out, and the overview's `caveats` say so.
2. **Ask the user.** Show the modules with their sizes and ask one question: "Explain all N: <titles>?", with "Yes, all N" first and "Leave some out" second. On "Leave some out", ask which to keep, as one multi-select question. If `coarse` is true, first say that each module page will stay high level and offer a narrower subject. If you can't ask, explain all of them and say so in the final message.
3. **Map how the modules connect, yourself.** Before any module, find what crosses module borders: the calls between modules, the shared stores and tables, the topics one module publishes and another consumes, and the actors and external services. This is the overview blueprint's content, and each module needs it to show its neighbours.
4. **Write the module blueprints in parallel.** Run one sub-agent per module, at most 6 at once, if your environment has them; otherwise do the modules one at a time. Give each: the module's id, title and paths; the list of all module ids and titles; the shared parts from step 3; the request's audience and depth; and the instruction to follow phases 1 to 3 of this skill for its module only, to write `modules/<id>/blueprint.json`, to link each part of another module with a node that has `"module": "<id>"` instead of explaining it, and to run `validate.mjs` on its blueprint and fix its own `[<id>]` messages, but not to build. Its blueprint is a full blueprint: map, overview, flows, decisions, failures, questions. Tell it too: if a path it was given does not serve the module's summary, it leaves that path out of the blueprint (no node, flow, failure or question for it) and names the path in its reply, with the module it belongs to. Move each path handed back to the module named, update that module's `paths`, and add the missing part to that module's blueprint, or have its sub-agent do so if it is still running.
5. **Write the overview blueprint** at the `blueprint` path: the `modules` list, one node per module with `"module": "<id>"`, the shared stores, actors and external services, and 2 to 6 flows that cross modules. Its decisions are about the split and the shared parts; its failures are the ones that reach more than one module. Point questions at a module with `"show": "module:<id>"`.
6. **Build once** from the overview blueprint in phase 4. It checks and renders every page together, and prefixes each message with the page it comes from.

A **refresh** diffs each module's `paths` since `generated.commit` and updates only the modules that changed, plus the overview when what crosses module borders changed.

## Phase 1: Read the design document (if given)

A design document gives you the components, flows and decisions without reading the code first. This is where the token saving comes from. At full depth, follow `references/full-depth.md` instead of the steps below.

1. Read it. For a long document, read the overview, architecture, data model, flow, alternatives and risks sections first.
2. Draft the component list, the data stores and tables, 2 to 6 flows, and the decisions with their reasons.
3. Note each claim that the code can confirm: names, schedules, concurrency, limits, retention, table names, statuses, retries, permissions.
4. Go to phase 2 in **verify mode**: confirm the noted claims and find the file and line for each component. Don't explore beyond that.

**A research dossier** (its first line is `<!-- blueprint:research dossier -->`, written by the `research` skill) describes a system whose code you don't have. Don't run `size.mjs` or phase 2. Every claim in it is already marked `[V]` (a source states it), `[I]` (inferred) or a gap. Write the blueprint as `references/blueprint-format.md` says under `generated.evidence`: no `generated.commit` or `generated.branch`, source links instead of files, `"inferred": true` for each `[I]` claim, a caveat for each gap and conflict, and nothing the dossier doesn't contain. Leave a decision's `alternatives` or `cost`, or a failure's `recovery` or `detect`, out when the dossier doesn't give it, even if you could find it in a source.

If the document and the code disagree, the code wins. Put the disagreement in `caveats`. If the code doesn't exist yet (a design for future work), mark those parts `"inferred": true` and set `generated.basis` to say so.

## Phase 2: Discover in the code

Skip to verify mode if phase 1 ran. Otherwise, follow `references/discovery.md`:

1. Find the entry points of the subject: deployables, scheduled jobs, consumers, HTTP routes, UI routes.
2. Follow the data. For each entry point, trace what it reads, writes, publishes and calls.
3. Collect the data stores and the tables the subject touches. Leave out unrelated tables.
4. Collect the numbers that explain behaviour: replicas, concurrency, schedules, batch sizes, rate limits, timeouts, retries, TTLs, retention.
5. Collect the **why**: decision records, design notes, and code comments that give a reason ("because", "so that", "we can't").
6. Collect the **what if**: retries, dead-letter queues, timeouts, fallbacks, idempotency checks, alerts. These become failure modes.
7. Collect the **status columns** and enums that drive a flow. These become lifecycles.
8. Collect the access rules: who can trigger or see what.

For a large codebase, run up to 4 parallel sub-agents (read-only search agents where your environment has them) if your environment has sub-agents. Split the work by area (deploy config, data layer, async processing, API and UI) and give each the brief in `references/discovery.md`. Merge their facts yourself.

**Fact format.** Record every fact as `claim | file:line`. A fact without a file reference is `inferred`.

## Phase 3: Write the blueprint

Read `references/blueprint-format.md`, then write the blueprint to the `blueprint` path from phase 0. The sizes below are for summary depth; `references/full-depth.md` replaces them at full depth. Build it in layers. Each layer answers a question a reader brings to the page.

1. **Map: what are the parts?** One node per moving part or store, 6 to 16 nodes. Put tables inside their store node. Merge minor helpers into the node that owns them. Place nodes on the grid in reading order: callers on the left, stores and externals on the right, async work in the middle. Group them with zones. One edge per real interaction, labelled with a verb phrase of at most 28 characters, with a data `state` so the colours mean something.
2. **Overview: what is it for?** `subtitle`: one plain sentence, at most about 15 words, that tells a newcomer what the system does for its users, the way a colleague would say it out loud: "Turns each uploaded photo into thumbnails and cleans up the ones nobody kept." Not a list of parts or stages, no colons or arrows, no jargon the page has yet to explain. `overview.text`: 2 or 3 short paragraphs on how the whole holds together. `overview.points`: the 3 to 5 key ideas a reader must hold, for example "bytes never pass through the API". `overview.files`: 2 to 4 files to start reading the code at.
3. **Flows: what happens, in what order?** 2 to 6 flows, each 2 to 8 steps, each one real scenario end to end ("User uploads a photo", "Nightly cleanup"). Each step highlights the edges it uses, in order, and has 1 to 3 sentences that explain why, not only what. Add `files` to a step when one place in the code does it. The page shows each flow on the map and as a sequence diagram, so the edge order inside a step matters.
4. **Decisions: why is it built this way?** The 2 to 5 choices that shaped the design. Each has `why`, the `alternatives` considered, its `cost`, and the parts it shaped. A node links to the decisions that shaped it in `detail.decisions`. When the document numbers its decisions, set `ref` ("D17").
5. **Failures: what if a part fails?** 2 to 5 failure modes, at least one per external dependency and queue. Each has `effect` (what the user or the system sees), `recovery`, `detect` when you know it, and the parts involved. A gap is a valid answer: "None today. Nothing retries it."
6. **Lifecycles: how does the data change?** One per status column that a flow moves, with its states and the transitions, each with the node or edge that makes it.
7. **Questions: what will a newcomer ask?** 3 to 6 questions with short answers, each with a `show` target that opens the step, part, decision or failure that answers it.
8. **Details and reference.** Each node gets a summary, key facts with sources and files with lines. Add `numbers`, a `glossary` for each term a newcomer won't know, `access` when roles matter, and `caveats`.
9. **Animation (rare).** Only when a scenario is about movement over time that the map and the sequence can't show, write one small self-contained `.html` file next to the blueprint and list it in `animations`. Most blueprints have none, and a flow shows at most one. `references/blueprint-format.md` has the rules.
10. **Provenance.** Set `generated.date` (today), `generated.commit` (`git rev-parse --short HEAD`), `generated.basis` and `generated.sources`. A blueprint from a research dossier has no `commit` or `branch`: it isn't tied to any repository, so set `generated.evidence: "public-sources"` instead. Mark everything you could not confirm `"inferred": true`.

Write for the audience: short sentences, active voice, concrete names. Explain a term the first time, or add it to `glossary`.

## Phase 4: Build and fix

```bash
node <skill-dir>/scripts/build.mjs <blueprint> <page> --no-strict
```

- **Errors** stop the build. Fix them and run again.
- **Layout warnings** (an edge crosses a node, labels overlap, a title is cut) make the map hard to read. Fix them: move a node to another cell, swap two columns, raise `colSpan` or `rowSpan`, set `fromSide`/`toSide`, set `labelAt`, or shorten the label. Run again until no layout warnings remain, or at most 5 rounds. Then list what remains in your final message.
- **Secret warnings** mean a value that looks like a credential got into the blueprint. Remove it.
- **Hints** point at explanation gaps: an edge that no flow uses, no decisions, no failure modes, no questions. Fill each gap the code or the design can answer. Leave the rest and don't invent content to silence a hint.

If you have a browser or preview tool, open the page and look at the overview, one step of each flow in the map and the sequence view, and one failure. Fix what looks wrong in the blueprint, not in the HTML.

## Phase 5: Check the explanation

Read the blueprint as the audience would. It is done when a reader can answer each of these from the page, without the code:

- What is the system for, and what are its main parts?
- What starts each flow, and what happens next, in order?
- Where does each important piece of data live, and how does its status change?
- Why is it built this way, and what does that cost?
- What happens when each external dependency or queue fails?
- Where in the code do I start?

For a guide split into modules, ask them of each module page, and also: from the overview page, which modules are there, and how do they connect? On each module page, check that every node and flow fits the module's one-line summary. A part that fits only "by area" belongs to another module: move it there.

Fix the blueprint for each question it can't answer, then build again. At full depth, then run the coverage check in `references/full-depth.md`.

## Phase 6: Deliver

1. **The page**, as a clickable link to the file: `[index.html](<absolute path of page>)`, using the `page` path from phase 0 exactly. Never only the folder. For a guide split into modules, this is the overview page; the sidebar reaches the rest.
2. **A 3-line summary**: the depth used, the parts, the flows, and anything marked inferred. For modules: the modules, with what each covers.
3. **Where the files are and why**: the `from` value of phase 0. For the default folder, add one line: the folder is ignored by git; to keep diagrams in a folder that is committed, set the `BLUEPRINT_DIR` environment variable (for example to `docs/architecture`; in Claude Code, `"env": {"BLUEPRINT_DIR": "docs/architecture"}` in `.claude/settings.json`) or ask for a folder in the request.
4. **End with two next steps**, opening the page first:
   - **Open locally** (the primary step): open the page in the user's browser. On a yes, run `open <page>` on macOS, `xdg-open <page>` on Linux or `start "" "<page>"` on Windows. With a tool that opens or previews a local file, use that instead.
   - **Publish** (the secondary step), only when a tool to publish an artifact or page is available. Don't publish without a yes: a diagram can expose internal architecture. The page makes no network requests, so it works as an artifact.

   Where you can offer choices as buttons or a question with options, offer "Open locally" first, marked as recommended, and "Publish" second. Otherwise end the message with one line that offers both, opening locally first. Leave out Publish when there is no publishing tool.

## Rules

- **Accuracy first.** Every node, table, edge, number, decision and failure needs a source in the code or the design document. Mark the rest `"inferred": true` and say what you based it on; the page flags it. Don't invent decisions, numbers, reasons or failure behaviour: leave them out instead.
- **No secrets.** Never put credentials, tokens, keys, connection strings, customer data or personal data in the blueprint, even if they are in the code. Names of environment variables are fine; values are not.
- **Edit the blueprint, not the HTML.** Hand edits to the page are lost on the next build.
- **Keep the blueprint readable.** It's the source the user reviews, and maybe commits.
- **Leave `generated.runs` alone.** The plugin's hook writes it after each turn that builds; on a refresh, keep the earlier entries.
- **Don't choose the folder yourself.** Use `scripts/outdir.mjs`, so that every run follows the user's setting.

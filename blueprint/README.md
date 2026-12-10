# blueprint

An agent skill for [Claude Code](https://docs.claude.com/en/docs/claude-code) that explains how a software system works. It analyses the services, jobs, queues, databases and tables, external APIs and the flows between them, and builds **one interactive guide** to them as a self-contained HTML page.

```text
/blueprint:unfold how does billing turn usage into invoices?
```

Open the page locally, present it in a meeting, or share it as an artifact. Use it to onboard an engineer, review a design, or walk a team through a feature.

To see what a pull request, branch or commit would do to a system once merged:

```text
/blueprint:preview the photo upload pipeline --against=https://github.com/acme/photos/pull/42
```

To write the technical design that a coding agent could rebuild an existing system from:

```text
/blueprint:reconstruct the billing service --target portable
```

See the made-up example in [`examples/photo-sharing-unfold`](examples/photo-sharing-unfold), and the same app split into modules in [`examples/photo-sharing-modules`](examples/photo-sharing-modules). Run `npm run example:unfold` and `npm run example:modules` to build their pages, `npm run example:preview` for the comparison in [`examples/photo-sharing-preview`](examples/photo-sharing-preview), and `npm run example:reconstruct` for the design in [`examples/photo-sharing-reconstruct`](examples/photo-sharing-reconstruct).

## What the page explains

A diagram shows where things are. A reader also needs to know in what order things happen, why the system is built this way, and what breaks when a part fails. The page answers each question in its own place:

| Question | Where on the page |
|---|---|
| What is it for, and what are the parts? | **Overview**: a short explanation, the 3 to 5 key ideas, the files to start reading at, and common questions with "Show me" links. |
| What happens, in what order? | **Flows**, step by step. The **Map** shows the whole route of a flow with a step number on each line. The **Sequence** view shows the same flow as a sequence diagram. Each step lists what moves (from, to, what data) and where in the code it happens. |
| Why is it built this way? | **Why**: the design decisions, each with its reason, the alternatives and what it costs. Opening one highlights the parts it shaped. |
| What if a part fails? | **Failures**: what the user sees, how the system recovers and how you notice. Opening one draws the parts involved as broken red lines. |
| How does the data change? | **Lifecycles** of status columns, in the Reference panel and in the details of each table. |
| What does this part do? | Hover a box to see a summary and the lines it uses. Click it for its details, what it sends and receives, its failure modes and the flows it appears in. |
| Is this true? | **Sources**: the commit, the documents read, and everything not verified in code. Anything not confirmed in the code gets an amber `?` marker. |

It is also easy to use:

- **Find** (`/`) searches components, tables, lines, steps, decisions, failures, questions and terms.
- **Zoom** with the buttons, `+` `-` `0`, or Ctrl or Cmd and scroll. Drag to pan. **Zoom to step** follows the current step.
- **Full screen** (`F`, or the button next to the zoom controls) gives the map and the side panel the whole screen. The panel scrolls on its own, so the map stays in view. Inside a frame that blocks full screen, such as an artifact viewer, it fills the frame instead. The button is hidden on screens under 1100 px.
- **Present mode** (`P`) goes full screen, hides the side panel and shows the step text under the diagram, for walking a room through the system. Leaving it leaves full screen too, unless you were in full screen before. In both modes an Exit button sits next to Map and Sequence. **Play** runs every flow in order.
- Light and dark themes. Deep links to a step, for example `index.html#upload/3`.
- **Self-contained.** No network requests, CDNs or web fonts. It works offline and inside sandboxed artifact viewers.

## Big systems: modules

Most subjects fit on one page. For a big one, `unfold` counts the subject's source lines first (`scripts/size.mjs`, the same count `reconstruct` uses). Over 60k lines, it splits the guide into 2 to 16 modules and asks you which to explain:

- an **overview page** of how the modules connect: the modules as parts, what they share, and the flows that cross them;
- one **page per module**, a full guide of its own, written in parallel by sub-agents;
- a **sidebar** on every page that links them. A guide with one page has no sidebar.

A part marked ↗ belongs to another module: its details link to that module's page, and a double click opens it. Find searches the modules too. The pages link with relative paths, so keep the folder together when you move or publish it. A refresh updates only the modules whose code changed.

## Requirements

- Claude Code, or another agent that supports the Agent Skills `SKILL.md` format.
- Node.js 18 or later. The scripts have no dependencies.

## Install

### As a Claude Code plugin

```text
/plugin marketplace add abumq/wolfpack
/plugin install blueprint@wolfpack
```

The commands are `/blueprint:unfold`, `/blueprint:preview` and `/blueprint:reconstruct`. Claude also picks them on its own when you ask it to explain or diagram a system, what a change does to one, or to reverse-engineer one for a rebuild.

### As a plain skill

Clone the repository and copy or symlink the skill folder into your skills directory:

```bash
git clone git@github.com:abumq/wolfpack.git
```

For you, in every project:

```bash
ln -s "$PWD/wolfpack/blueprint/skills/unfold" ~/.claude/skills/unfold
ln -s "$PWD/wolfpack/blueprint/skills/preview" ~/.claude/skills/preview   # optional; needs unfold next to it
ln -s "$PWD/wolfpack/blueprint/skills/reconstruct" ~/.claude/skills/reconstruct   # optional; needs unfold next to it (discovery guide, line counter)
```

For one project, shared with your team through git:

```bash
mkdir -p .claude/skills && cp -R wolfpack/blueprint/skills/unfold .claude/skills/
```

Start a new Claude Code session. As plain skills the commands are `/unfold`, `/preview` and `/reconstruct`. `preview` uses `unfold`'s renderer and `reconstruct` uses its line counter, both through `../unfold`, so install them side by side.

## Use

```text
/blueprint:unfold <what to explain> [design doc] [--depth summary|full] [--out <folder>]
```

Examples:

```text
/blueprint:unfold the order checkout flow
/blueprint:unfold how notifications get from an event to an email, for new backend engineers
/blueprint:unfold the search indexing pipeline docs/design/search-indexing.md
/blueprint:unfold the reporting service https://wiki.example.com/reporting-design --out docs/architecture/reporting
```

`--depth full` covers everything a large design document names: every part, table, flow, number and numbered decision (shown as `D17` links), with a coverage check at the end. It is picked when you ask for everything or every decision, or when the design document is over about 800 KB. For one of 100 to 800 KB, the agent asks. The default, `summary`, explains the main parts.

The agent asks up to 3 questions only when the subject is unclear. It then writes two files: `model.json`, the system model, and `index.html`, the page.

### Session title

The session gets the title `Blueprint: <summary of the request>`, for example `Blueprint: Order checkout flow`, so you can find it among your other sessions.

- **As a plugin,** a `UserPromptSubmit` hook sets the title from the request as soon as you send `/blueprint:unfold`. It leaves out the design document, the `--out` folder, `--depth` and filler words such as "how does". It does nothing for other prompts.
- **Where the agent has a tool that renames the session,** for example in the Claude desktop app, the agent also sets a shorter summary of the subject once it has scoped the request.
- **As a plain skill,** there is no hook. The title changes only where the agent has a rename tool.

### Where the files go

By default, in `.blueprint/<slug>/` at the root of the repository. The folder has its own `.gitignore`, so it adds nothing to `git status` and nothing to commit.

To keep them somewhere else:

- **For one diagram,** name the folder in the request: `--out docs/architecture/billing`, or "save it in ~/notes".
- **For every diagram,** set `BLUEPRINT_DIR`. A relative path starts at the repository root. A folder outside the repository gets a level for each repository, for example `~/blueprints/<repo>/<slug>/`. To set it for a team, add it to the project's `.claude/settings.json`:

  ```json
  { "env": { "BLUEPRINT_DIR": "docs/architecture" } }
  ```

  To set it for yourself, add `export BLUEPRINT_DIR=~/blueprints` to your shell profile, or put the `env` block in `~/.claude/settings.json`.

A refresh finds the existing model first, wherever it is, including the `docs/architecture/<slug>/` folder that version 0.1 used.

At the end the agent links the page and offers to open it in your browser. If a tool to publish artifacts is available, it also offers to publish the page, but it doesn't publish unless you say yes, because a diagram can expose internal architecture.

### Give a design document to save tokens

The second argument is optional: a technical design document, as a file path, a URL, or a link to an artifact or page the agent can read.

- **With a design document,** the agent reads it first and takes the components, flows and decisions from it. It then checks only the key claims in the code: names, schedules, limits, tables, statuses, retries, permissions. This uses far fewer tokens and is faster. Where the document and the code disagree, the code wins and the page lists the disagreement under Caveats.
- **Without one,** the agent explores the code before it builds the page: entry points, deploy config, queues, schema, clients, routes, retry and failure handling. This is more thorough for systems with no up-to-date design, and it uses more tokens.

A design for something not built yet works too. The parts with no code are marked as not verified.

### Refresh a diagram

Run the same request again. If `model.json` exists for the subject, the agent reads it, checks what changed in the cited files since the recorded commit, and updates only that.

## See what a change does

```text
/blueprint:preview <what to explain> --against=<PR | branch | commit> [--base <ref>] [--out <folder>]
```

Examples:

```text
/blueprint:preview the order checkout flow --against=https://github.com/acme/shop/pull/812
/blueprint:preview billing --against=feature/usage-batching
/blueprint:preview the search indexing pipeline --against=4f9c2e1 --base=release/2.3
```

The agent builds the guide of the system as it is (**Current**), then a small second pass with the change applied (**After**). The page has a control in the header to switch between three views:

- **Current**: the system on the base branch, exactly like an `unfold` page.
- **After**: the system once the change is merged.
- **After + marks**: After, with new parts in green, changed parts in amber with what changed in their details, and removed parts faded where they were. The overview starts with what the change does.

If the change doesn't touch the system, the control is greyed out and says so. `?view=after` and `?view=marked` on the page URL open a view directly; `C` switches between Current and After + marks.

What is compared:

- **The change:** a GitHub PR (URL, `#123` or `123`, needs the [`gh`](https://cli.github.com) CLI), a branch, or a commit. For a commit, the change is that commit and everything before it that isn't on the base yet.
- **The base (Current):** `--base` when you give one (`HEAD` is your current checkout's last commit). Otherwise the PR's base branch, so a stacked PR compares against the branch it sits on. Otherwise the remote's default branch (`origin/HEAD`); the agent asks if that isn't set. Uncommitted changes never count.
- **Your checkout is never touched.** Both sides are read from temporary git worktrees.

The files go in `.blueprint/<slug>--vs-<change>/`, next to the `unfold` guide of the same subject: `current.json`, `after.json`, `change.json` and `index.html`. When an `unfold` guide of the subject exists at the base commit, it is reused as Current. Run the request again after new commits on the PR, and only the After pass runs again.

## Reconstruct a system for a rebuild

```text
/blueprint:reconstruct <system> [design doc] [--include a,b] [--exclude c] [--target same-stack|portable] [--out <folder>]
```

Examples:

```text
/blueprint:reconstruct the photo sharing backend
/blueprint:reconstruct services/billing --target portable
/blueprint:reconstruct the monorepo --include invoicing,payments
```

The agent works the other way round from a design: it reads the code and writes the technical design that would let a coding agent **build the system again** without the code. The design names every table and column, endpoint and field, status and error code, topic and payload, rule, limit, retry and failure behaviour, and the platform pieces the system uses but doesn't own, written as contracts. The build is cut into ordered **chunks** of at most about 3,000 lines each, each with what it depends on, its build steps, its acceptance checks (taken from the original tests where there are some) and an estimate.

The files go in `.blueprint/<slug>--reconstruct/`: `design.md`, `chunks/NN-<slug>.md`, `scope.json` and `index.html`, one page with the design and the chunks, a contents rail and links between them. The page draws its Mermaid diagrams (architecture, data model, sequences) in the page's light or dark theme. Opened locally, it loads Mermaid 12.4.1 from jsDelivr, pinned and checked against its hash; this is the only network request any blueprint page makes. Offline, it shows each diagram's source instead. Published as an artifact, the viewer draws them with its own Mermaid.

### What it can and can't recover

The code holds what the system does and how, so those can be complete. It holds only part of why, and nothing of what lives outside the repository. So:

- every fact not confirmed in the code is marked **Inferred** or **Unknown**, and each unknown is an open question with the default the build uses;
- every design decision has its reason and its evidence (a file and line, a PR, a commit, or "inferred");
- behaviour that looks accidental is listed under **As-built quirks** with a keep-or-fix recommendation, so a rebuild doesn't copy a bug by mistake;
- `--target portable` writes every platform dependency as an interface to implement, for a rebuild on another stack.

Before it delivers, a sub-agent that sees only the design answers questions whose answers came from the code. Each miss is fixed, and the score is reported.

### Size limits

The agent measures the subject first, in non-blank lines of hand-written source (tests counted apart; generated, vendored and minified files skipped):

| Size | What happens |
|---|---|
| Up to 60k lines | One design covers the whole subject. |
| 60k to 600k lines | The agent splits it into 2 to 16 subsystems and asks which to include. With **4 or fewer, all start selected** and you can exclude some. With **more than 4, none starts selected** and you must select at least one. A selection over 150k lines is refused: select fewer. `--include` or `--exclude` in the request skips the question. |
| Over 600k lines, or more than 16 subsystems | The agent pushes back: it tells you the size and suggests the largest folders as smaller scopes. Run it again on one of them. |

Where an included subsystem calls an excluded one, the call is written as a contract, so the chunks still build.

## Keys

| Key | Action |
|---|---|
| `←` `→` | Previous or next step |
| `Space` | Play or pause |
| `1`–`9` | Open a flow |
| `S` | Switch between the map and the sequence |
| `/` | Find |
| `+` `-` `0` | Zoom in, zoom out, fit |
| `F` | Full screen |
| `P` | Present mode (full screen, no side panel) |
| `Esc` | Close the details, or leave full screen or present mode |
| `C` | On a `preview` page: switch between Current and After + marks |

## How it works

The agent never hand-writes the HTML. It writes a **system model**: a JSON file with nodes on a grid, the tables in each store, edges with a data kind and a label, flows of steps, decisions, failure modes, lifecycles, questions, and sources for each fact. Then:

```bash
node skills/unfold/scripts/build.mjs .blueprint/<slug>/model.json .blueprint/<slug>/index.html
```

The build validates the model and stops on errors (unknown references, overlapping nodes, duplicate ids). It warns about anything that makes the map hard to read: a line that crosses a box, overlapping labels, a cut-off title, too many tables for a box. It warns about values that look like secrets, such as keys, tokens or URLs with passwords. And it gives hints about explanation gaps, such as a line that no flow uses or a model with no decisions or failure modes. The agent fixes these and builds again.

The layout engine routes every line through the gutters between grid cells and gives lines that share a gutter their own lane. The page and the validator run the same engine, so the warnings match what you see.

You can edit `model.json` yourself and rebuild. See [the model format](skills/unfold/references/model-format.md) and [the JSON Schema](skills/unfold/assets/model.schema.json).

## Accuracy and privacy

- Every component, table, connection, number, decision and failure mode should cite a file and line, or a design document. Anything else is marked not verified.
- The skill tells the agent never to invent a reason or a failure behaviour, and never to copy credentials, tokens, connection strings, customer data or personal data into the model. The validator flags common secret formats as a second check.
- The page is static. It sends nothing anywhere.

## Limits

- One page is best for 6 to 16 components. A bigger system splits into modules, each its own page; past about 600k source lines even a module page stays high level, so a narrower subject reads better.
- The grid placement comes from the agent. If a map looks crowded, ask it to move parts or split the system.
- File references link to your repository only when the model has `repo.url`, for example a GitHub URL.

## Development

```bash
cd blueprint
npm test          # node:test, no dependencies
npm run example:unfold   # rebuild the example page
npm run example:modules   # rebuild the example split into modules
npm run example:preview   # rebuild the example comparison
npm run example:reconstruct   # rebuild the example design
npm run validate -- path/to/model.json
```

```text
blueprint/
├── .claude-plugin/plugin.json
├── hooks/                        # hooks.json and the session title hook
├── skills/unfold/
│   ├── SKILL.md                  # the workflow the agent follows
│   ├── references/               # model format and discovery guide
│   ├── assets/                   # template.html, layout.js, model.schema.json
│   └── scripts/                  # outdir.mjs, size.mjs, build.mjs, validate.mjs, lib/{check,set,count}.mjs
├── skills/preview/
│   ├── SKILL.md                  # the comparison workflow
│   ├── references/               # the After pass and change.json
│   ├── assets/                   # the overlay: view control and marks
│   └── scripts/                  # resolve.mjs, worktree.mjs, outdir.mjs, build.mjs, lib/diff.mjs, lib/mark.mjs
├── skills/reconstruct/
│   ├── SKILL.md                  # the reverse-engineering workflow
│   ├── references/               # design format, extraction, fidelity check
│   ├── assets/                   # template.html
│   └── scripts/                  # scope.mjs, outdir.mjs, build.mjs, validate.mjs, lib/{scope,check,markdown}.mjs (counts with unfold's lib/count.mjs)
├── examples/photo-sharing-unfold/  # made-up example model
├── examples/photo-sharing-modules/  # the same app as an overview and two modules
├── examples/photo-sharing-preview/  # made-up comparison: current.json, after.json, change.json
├── examples/photo-sharing-reconstruct/  # made-up design: design.md and chunks/
└── tests/
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)

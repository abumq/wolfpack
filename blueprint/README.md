# blueprint

Agent skills for Claude Code, Codex, GitHub Copilot and Cursor that turn a codebase, or the published record of a system, into **one interactive HTML page** that explains how a system works: its parts, how data moves between them, why it's built that way, and what breaks when a part fails.

| Command | You get |
|---|---|
| `/blueprint:unfold <system>` | A guide to the system as it is: an architecture map, step-by-step flows, design decisions, failure modes. |
| `/blueprint:preview <system> --against=<PR, branch or commit>` | The same guide, before and after a change, with what's new, changed and removed marked. |
| `/blueprint:reconstruct <system>` | A technical design detailed enough for a coding agent to rebuild the system, split into ordered build chunks. |
| `/blueprint:research <system or topic>` | The `unfold` guide for a system whose code you don't have, reconstructed from official docs, engineering blogs, papers and talks. Every claim links to its source and is marked verified, inferred or unknown. |

See the made-up examples, with screenshots, under [Examples](#examples), and guides to real systems in the [blueprints index](https://abumq.github.io/blueprints/).

## Install

You need Node.js 18 or later. Each agent also picks the skills on its own when you ask it to explain, diagram or compare a system.

### Claude Code

```text
/plugin marketplace add abumq/wolfpack
/plugin install blueprint@wolfpack
```

The commands are `/blueprint:unfold`, `/blueprint:preview`, `/blueprint:reconstruct` and `/blueprint:research`.

Without the plugin, symlink `skills/unfold` into `~/.claude/skills/` (and `preview`, `reconstruct` or `research` beside it: they need `unfold`). The commands are then `/unfold`, `/preview`, `/reconstruct` and `/research`.

### Codex, GitHub Copilot and Cursor

All three read skills from `~/.agents/skills/`. Clone the repository and link the skills there:

```bash
git clone https://github.com/abumq/wolfpack.git ~/wolfpack
```

```bash
mkdir -p ~/.agents/skills && for s in unfold preview reconstruct research; do ln -s ~/wolfpack/blueprint/skills/$s ~/.agents/skills/$s; done
```

Keep the four side by side: `preview`, `reconstruct` and `research` use `unfold`'s scripts. To share them with one repository instead, put them in its `.agents/skills/` folder. Copilot also reads `.github/skills/`, `~/.copilot/skills/` and `~/.claude/skills/`. Cursor also reads `.cursor/skills/` in a repository and `~/.cursor/skills/`. If Cursor doesn't list the skills, link them into `~/.cursor/skills/` too:

```bash
mkdir -p ~/.cursor/skills && for s in unfold preview reconstruct research; do ln -s ~/wolfpack/blueprint/skills/$s ~/.cursor/skills/$s; done
```

Run `git pull` in `~/wolfpack` to update.

- **Codex:** mention the skill with `$`, for example `$unfold how does billing turn usage into invoices?`, or pick it from `/skills`.
- **Copilot:** use it as a slash command, for example `/unfold how does billing turn usage into invoices?`. In the CLI, `/skills list` shows what is installed.
- **Cursor:** type `/` in Agent chat and pick the skill, for example `/unfold how does billing turn usage into invoices?`.

### What only the Claude Code plugin adds

Its hooks set the session title and, after each run, record its tokens, sub-agents and estimated cost in the blueprint, and show the models that built a page in its Sources tab. Installed any other way, the skills do everything else the same.

## Examples

```text
/blueprint:unfold how does billing turn usage into invoices?
/blueprint:unfold the search indexing pipeline docs/design/search-indexing.md
/blueprint:preview the checkout flow --against=https://github.com/acme/shop/pull/812
/blueprint:reconstruct services/billing --target portable
/blueprint:research how does Slack deliver messages to every open client?
/blueprint:unfold how does checkout work? --color purple
```

In Codex, write `$unfold` instead of `/blueprint:unfold`; in Copilot and Cursor, `/unfold`.

**Accent colour.** Pages use a `green` accent by default. Ask for `blue`, `red`, `purple`, `pink`, `orange`, `teal`, `indigo` or `gray` with `--color <name>` or in plain words ("use a pink accent"); each is tuned for the light and the dark theme. The colour is saved with the source (`accent` in `blueprint.json`, `accent:` in a reconstruction's `design.md`), so a rebuild keeps it. To rebuild a page you already have in another colour, pass `--color` to the build script:

```bash
node skills/unfold/scripts/build.mjs path/to/blueprint.json --color blue
```

From this folder, `npm run build:unfold path/to/blueprint.json --color=blue` does the same (as do `build:preview` and `build:reconstruct`).

Each folder in [`examples/`](examples) holds the source files of a made-up system. Build their pages with `npm run example:unfold` (and `example:modules`, `example:preview`, `example:reconstruct`, `example:research`), then open each folder's `index.html`.

### `unfold`: [photo-sharing-unfold](examples/photo-sharing-unfold)

The overview: every part of the system on one map, grouped by where it runs, with lines coloured by the data they carry, and the key ideas beside it.

![The unfold overview: an architecture map of a photo app beside its key ideas](https://abumq.github.io/blueprints/photo-sharing-unfold/screenshot-overview.png)

A flow, step by step: the step's parts and lines light up on the map, and the guide says what moves, between which parts, and where in the code it happens.

![Step 4 of the upload flow: the event from storage to the worker lit on the map, with the step explained beside it](https://abumq.github.io/blueprints/photo-sharing-unfold/screenshot-flow.png)

The same flow as a sequence diagram.

![The upload flow as a sequence diagram, with the current step highlighted](https://abumq.github.io/blueprints/photo-sharing-unfold/screenshot-sequence.png)

### `unfold` on a big system: [photo-sharing-modules](examples/photo-sharing-modules)

An overview page of how the modules connect, with a sidebar to each module's own page.

![The overview of a guide split into modules, with a sidebar of modules and a map of how they share a database](https://abumq.github.io/blueprints/photo-sharing-modules/screenshot-overview.png)

### `preview`: [photo-sharing-preview](examples/photo-sharing-preview)

What a pull request changes, on the map: a new dead-letter topic, a changed worker and a removed email provider, with the changed flows marked and a summary beside it.

![After + marks view of a pull request: new, changed and removed parts marked on the map](https://abumq.github.io/blueprints/photo-sharing-preview/screenshot-after-marks.png)

### `reconstruct`: [photo-sharing-reconstruct](examples/photo-sharing-reconstruct)

A design that a coding agent can rebuild the system from, with its size, its decisions and what was inferred or is unknown counted up front.

![The reconstruction design: scope, chunk count, decisions and open questions](https://abumq.github.io/blueprints/photo-sharing-reconstruct/screenshot-design.png)

Each build chunk lists its goal, dependencies, scope, build steps and the acceptance checks that say it's done.

![Chunk 01 of the build plan, with its build steps and acceptance checks](https://abumq.github.io/blueprints/photo-sharing-reconstruct/screenshot-chunk.png)

### `research`: [photo-sharing-research](examples/photo-sharing-research)

A guide built only from published sources: each source is listed, facts no source states are marked `?`, and conflicts and unknowns are called out.

![The Sources tab of a research guide: its published sources, the facts not stated by a source, and its caveats](https://abumq.github.io/blueprints/photo-sharing-research/screenshot-sources.png)

## What's on the page

- **Overview**: what the system is for, its key ideas, and where to start reading the code.
- **Flows**: each scenario step by step, on the map or as a sequence diagram.
- **Why**: the design decisions, with their reasons and costs.
- **Failures**: what happens when each dependency fails, and how it recovers.
- **Sources**: every fact links to a file and line; anything not confirmed in the code is marked `?`.

Find with `/`, step with `←` `→`, present with `P`. `unfold` and `preview` pages make no network requests, so they work offline and as shared artifacts. A `reconstruct` page opened locally loads Mermaid from jsDelivr to draw its diagrams.

## Good to know

- **Give it a design doc** (a path or URL after the subject) to save tokens: the agent reads the doc and only checks the key claims in the code.
- **Big systems split into modules.** Over 60k source lines, `unfold` makes an overview page plus one page per module, linked by a sidebar, and asks which modules to explain.
- **Files go in `.blueprint/<slug>/`**, which git ignores. Set `BLUEPRINT_DIR` (for example `docs/architecture`) to keep them somewhere you commit.
- **Run the same request again to refresh.** Only what changed in the code is updated.
- **Each run records its cost** with the Claude Code plugin. Tokens by model and an estimated cost at API list prices go in the blueprint (`generated.runs`), or in `change.json` for `preview`. Set `BLUEPRINT_NO_USAGE=1` to turn it off.
- **Your checkout is never touched.** `preview` reads both sides from temporary git worktrees.
- **`research` needs web access and shows its evidence.** It writes a research dossier (`research.md`, beside the blueprint) where each claim cites its sources and says whether a source states it or it is inferred, then lists what the sources don't say. The page says it comes from published sources only. It describes the public record, not the system's internal design.
- **`reconstruct` sizes the system first.** Over 60k lines, you pick subsystems; over 600k, it asks you to narrow the scope.

Details: [blueprint format](skills/unfold/references/blueprint-format.md) · [comparisons](skills/preview/references/change-format.md) · [design format](skills/reconstruct/references/design-format.md) · [research dossier](skills/research/references/dossier-format.md) · [contributing](CONTRIBUTING.md)

## License

[MIT](LICENSE)

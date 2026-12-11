# blueprint

Claude Code skills that turn a codebase, or the published record of a system, into **one interactive HTML page** that explains how a system works: its parts, how data moves between them, why it's built that way, and what breaks when a part fails.

| Command | You get |
|---|---|
| `/blueprint:unfold <system>` | A guide to the system as it is: an architecture map, step-by-step flows, design decisions, failure modes. |
| `/blueprint:preview <system> --against=<PR, branch or commit>` | The same guide, before and after a change, with what's new, changed and removed marked. |
| `/blueprint:reconstruct <system>` | A technical design detailed enough for a coding agent to rebuild the system, split into ordered build chunks. |
| `/blueprint:research <system or topic>` | The `unfold` guide for a system whose code you don't have, reconstructed from official docs, engineering blogs, papers and talks. Every claim links to its source and is marked verified, inferred or unknown. |

See the made-up examples in [`examples/`](examples).

## Install

```text
/plugin marketplace add abumq/wolfpack
/plugin install blueprint@wolfpack
```

You need Node.js 18 or later. Claude also picks the skills on its own when you ask it to explain, diagram or compare a system.

Without the plugin, symlink `skills/unfold` into `~/.claude/skills/` (and `preview`, `reconstruct` or `research` beside it: they need `unfold`). The commands are then `/unfold`, `/preview`, `/reconstruct` and `/research`, with no session titles or cost records, which come from the plugin's hooks.

## Examples

```text
/blueprint:unfold how does billing turn usage into invoices?
/blueprint:unfold the search indexing pipeline docs/design/search-indexing.md
/blueprint:preview the checkout flow --against=https://github.com/acme/shop/pull/812
/blueprint:reconstruct services/billing --target portable
/blueprint:research how does Slack deliver messages to every open client?
```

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
- **Each run records its cost.** Tokens by model and an estimated cost at API list prices go in the blueprint (`generated.runs`), or in `change.json` for `preview`. Set `BLUEPRINT_NO_USAGE=1` to turn it off.
- **Your checkout is never touched.** `preview` reads both sides from temporary git worktrees.
- **`research` needs web access and shows its evidence.** It writes a research dossier (`research.md`, beside the blueprint) where each claim cites its sources and says whether a source states it or it is inferred, then lists what the sources don't say. The page says it comes from published sources only. It describes the public record, not the system's internal design.
- **`reconstruct` sizes the system first.** Over 60k lines, you pick subsystems; over 600k, it asks you to narrow the scope.

Details: [blueprint format](skills/unfold/references/blueprint-format.md) · [comparisons](skills/preview/references/change-format.md) · [design format](skills/reconstruct/references/design-format.md) · [research dossier](skills/research/references/dossier-format.md) · [contributing](CONTRIBUTING.md)

## License

[MIT](LICENSE)

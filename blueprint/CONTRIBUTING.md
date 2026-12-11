# Contributing

Thanks for helping. Issues and pull requests are welcome.

## Setup

You need Node 18 or later. There are no dependencies to install.

```bash
npm test          # run the tests
npm run example:unfold    # rebuild examples/photo-sharing-unfold/index.html
npm run example:modules   # rebuild examples/photo-sharing-modules (an overview and two module pages)
npm run example:preview   # rebuild examples/photo-sharing-preview/index.html
npm run example:reconstruct   # rebuild examples/photo-sharing-reconstruct/index.html
npm run example:research   # check examples/photo-sharing-research/research.md and build its page
```

## Where things live

| Path | What |
|---|---|
| `skills/unfold/SKILL.md` | The instructions the agent follows. |
| `skills/unfold/references/` | The blueprint format and the discovery guide, read on demand. |
| `skills/unfold/assets/layout.js` | Grid layout and edge routing, shared by the page and the validator. |
| `skills/unfold/assets/template.html` | The page: styles, rendering, controls and animation. |
| `hooks/` | `hooks.json`, the hook that sets the session title (`session-title.mjs`, with the logic in `title.mjs`), and the Stop hook that records what a run used (`record-usage.mjs`). |
| `skills/unfold/scripts/` | `outdir.mjs`, `size.mjs`, `build.mjs`, `validate.mjs`; the checks in `lib/check.mjs`, guides split into modules in `lib/set.mjs`, the line counter in `lib/count.mjs` (shared with reconstruct), and the transcript usage counter in `lib/usage.mjs`. |
| `skills/unfold/assets/prices.json` | API list prices for the cost estimate. Update it, and its `id`, when prices change. |
| `skills/preview/` | The comparison skill: `SKILL.md`, its references, the overlay in `assets/`, and `resolve.mjs`, `worktree.mjs`, `outdir.mjs`, `build.mjs` with the comparison in `lib/diff.mjs` and the marked view in `lib/mark.mjs`. It uses unfold's renderer and checker unchanged. |
| `skills/reconstruct/` | The reverse-engineering skill: `SKILL.md`, its references (design format, extraction, fidelity check), the page template in `assets/`, and `scope.mjs`, `outdir.mjs`, `build.mjs`, `validate.mjs` with the sizing in `lib/scope.mjs` (counting with unfold's `lib/count.mjs`), the checks in `lib/check.mjs` and a small Markdown renderer in `lib/markdown.mjs`. |
| `skills/research/` | The research skill: `SKILL.md`, its references (where to find and how to weigh sources, the dossier format), and `check.mjs` with the dossier checks in `lib/dossier.mjs`. It writes no blueprint or page of its own: it follows unfold's `SKILL.md` and uses unfold's `outdir.mjs` and `build.mjs` unchanged, with `generated.evidence: "public-sources"` in the blueprint. |
| `examples/` | Made-up blueprints and designs. Keep them free of real company or product names. `photo-sharing-research` uses made-up sources on `example.com` domains. |
| `tests/` | `node:test` tests. |

## Guidelines

- Keep the page self-contained: no network requests, CDNs or web fonts. It must work offline and inside sandboxed artifact viewers.
- Keep the scripts dependency-free.
- A blueprint change in the format needs a matching change in `references/blueprint-format.md`, `assets/blueprint.schema.json` and the validator.
- Add a test for a new validator check or a layout fix.
- A new explanation section in the blueprint needs a place in the page, an example in `examples/photo-sharing-unfold`, and a hint in the validator when it is missing.
- `preview` injects an overlay into unfold's page and relies on `#blueprint-data`, `#subtitle`, `#flowTabs` and the `data-id`, `data-table`, `data-edge` and `data-node` attributes. A test fails when the template loses one of them; update the overlay with the template.
- Rebuild the example and look at it in a browser, in both themes and in the map and sequence views, before you open a pull request that changes the renderer.

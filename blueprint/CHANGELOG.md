# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [1.3.0] - 2026-12-14

### Added

- Four more accent colours: `orange`, `teal`, `indigo` and `gray`, each tuned for the light and the dark theme. `green` is still the default and looks the same; `teal` is bluer. The skills map other colours to the nearest one (navy → indigo, cyan → teal, yellow → orange).

### Changed

- The skills' argument hints show three colours, `--color green|blue|red|…`. The README and `references/blueprint-format.md` list all nine.

## [1.2.0] - 2026-12-14

### Added

- An accent colour for every page: `green` (the default, the same teal as before), `blue`, `purple`, `red` or `pink`, each tuned for the light and the dark theme. Pass `--color <name>` to `build.mjs` in `unfold`, `preview` and `reconstruct` (`research` builds through `unfold`), or save it with the source: `accent` in `blueprint.json` (the overview blueprint for a guide split into modules, and `current.json` for `preview`), `accent:` in a reconstruction's `design.md`. `--color` wins. The skills take the colour from the request, as `--color blue`, `color=blue` or plain words.
- `npm run build:unfold <blueprint> --color=pink` works without `--` before the flags; the same goes for `build:preview` and `build:reconstruct`.

### Changed

- `reconstruct` pages use the green accent by default, like the other pages, instead of blue.

## [1.1.4] - 2026-12-12

### Changed

- `unfold` (and `research`, which writes its blueprint the same way) asks for a plain one-sentence subtitle of about 15 words: what the system does for its users, as a colleague would say it, not a list of parts or stages. Indexes of blueprints show it as the guide's summary.
- The README links the [blueprints index](https://abumq.github.io/blueprints/) of guides to real systems.

## [1.1.3] - 2026-12-12

### Added

- Cursor in the README's install steps. It reads the same `~/.agents/skills/` as Codex and Copilot; a second command links the skills into `~/.cursor/skills/` when Cursor doesn't list them. Call a skill with `/` in Agent chat, for example `/unfold`.

### Changed

- The README's example screenshots load from GitHub Pages, and the image files are no longer in the plugin, which is about 2.5 MB smaller.

## [1.1.0] - 2026-12-12

### Added

- Install steps for Codex and GitHub Copilot in the README: link the four skills into `~/.agents/skills/`, which both read, and call them with `$unfold` in Codex or `/unfold` in Copilot. The Claude Code plugin's hooks (session titles, usage records and the models in Sources) don't come with them.

### Changed

- The skills no longer name Claude-only things: sub-agents are "read-only search agents where available" instead of the Explore agent, `BLUEPRINT_DIR` is an environment variable with the Claude Code setting as one example, and the skills name each other as "the `unfold` skill" rather than by the plugin command.

## [1.0.1] - 2026-12-12

### Changed

- Warnings fail the build by default, in every build, validate and check script: `--strict` is no longer needed. Pass `--no-strict` to let warnings through; `--strict` is still accepted. The npm scripts drop `--strict`.
- The skills build with `--no-strict`, as before, so a run that leaves a layout warning after its rounds of fixes still gets its page and lists what remains. The usage hook rebuilds pages the same way.
- A build stopped by warnings says so: "fix the errors and warnings above (--no-strict lets warnings through)".

## [1.0.0] - 2026-12-12

The first stable release. The blueprint format, the change format of `preview`, the design format of `reconstruct` and the research dossier are stable from here: a change that breaks a file written by 1.x needs a new major version.

### Added

- Screenshots of each example, in dark mode, beside its files and under Examples in the README.
- The Sources tab shows, under Generated, the models that the latest recorded run used, the one that wrote the most first: "Claude Opus 5.5", with the model id in its tooltip. The plugin's Stop hook records the run after the page is built, so it now builds the run's pages again, each to the same path, once the run is recorded.

### Changed

- The mouse wheel or a trackpad scroll zooms the map and the animation, about the point under the pointer, with no Ctrl or Cmd needed. Wheeling out when they are not zoomed in scrolls the page as before. Ctrl or Cmd and scroll, and a trackpad pinch, still zoom.
- While the map or the animation is zoomed in, the hand cursor shows over everything in it, its parts included, and turns to a closed hand while you drag to pan. A finger drag pans on a touch screen too, instead of scrolling the page.
- A sideways wheel or swipe pans the zoomed map, and scrolls the map's box when the map is wider than it. The map can also be dragged at 100% when it is bigger than its box, for example in a narrow window.

### Removed

- The date and commit beside Find in the top bar. The Sources tab already shows them, with the branch.

## [0.10.1] - 2026-12-11

### Changed

- Prev and Next (and the arrow keys) carry on into the neighbouring flow: Next on a flow's last step opens the first step of the next flow, and Prev on a flow's first step opens the last step of the previous flow. Their tooltips name that flow, and they are disabled only on the very first and very last step of the page.
- While playing, a thin bar along the bottom of the Pause button fills over the current step's time, so you can see when the next step comes.

## [0.10.0] - 2026-12-11

### Added

- `blueprint:research`: explains a system whose code you don't have, from published sources. It searches the owner's docs, engineering blog, papers and talks first, weighs each source by tier (primary, credible secondary, community), cross-checks the key claims, and writes a research dossier (`research.md`) where each claim cites its sources and is marked verified or inferred, with conflicts and gaps listed. It then follows `unfold` with the dossier as the design document, so the page is an ordinary unfold guide.
- `scripts/check.mjs` of `research` checks the dossier: every claim cites what it rests on, a verified claim rests on a primary source or two secondary publishers and never on community sources alone, every flow step cites claims, and every cited id exists. It hints at claims that rest only on sources over 5 years old.
- `generated.evidence` in the unfold blueprint: `"public-sources"` marks a blueprint built from published documents. The checker then asks for source links (`detail.links`) on nodes instead of files, and a `source` on each decision and failure that is not inferred. The page says "Not stated by a source" instead of "Not verified in code", and its Sources panel says the blueprint comes from published sources only. Such a blueprint has no `generated.commit` or `branch`: the build rejects them, and the page never shows a commit.
- The session title `Blueprint research: <summary>` for `/blueprint:research`, and cost records for research runs, like unfold's.
- The example `examples/photo-sharing-research`: a made-up dossier and the blueprint built from it.

### Changed

- **The model is now called a blueprint.** `model.json` is `blueprint.json` (and `modules/<id>/blueprint.json`), `assets/model.schema.json` is `assets/blueprint.schema.json`, and `references/model-format.md` is `references/blueprint-format.md`. `outdir.mjs` prints `blueprint` instead of `model`, preview's `outdir.mjs` prints `unfoldBlueprint` instead of `unfoldModel`, and the page reads its data from `#blueprint-data`. The skills, messages and docs say blueprint throughout. Cost records still say `models`: those are the AI models a run used.
- An existing guide keeps working: `outdir.mjs` (unfold's and preview's) renames a `model.json` it finds, and each `modules/<id>/model.json`, to `blueprint.json`, and lists them in `migrated`.

## [0.9.1] - 2026-12-11

### Fixed

- `unfold` assigns each path to a module by what it does, from its entry point and callers, not by its folder. A path that no module covers is left out and named in the overview's caveats.
- A module sub-agent leaves out a path that doesn't serve its module and hands it back with the module it belongs to, instead of writing a flow for it. The orchestrator moves it there.
- The final check tests that every node and flow on a module page fits the module's one-line summary.

## [0.9.0] - 2026-12-11

### Added

- `unfold` splits a big system into modules: an overview page of how the modules connect, and one page per module, linked by a sidebar that shows only when a guide has more than one page. The overview model lists `modules`; each module has its own model at `modules/<id>/model.json`. The build checks and renders every page together, from the overview model or from any module model.
- `scripts/size.mjs` counts the subject's source lines first. Up to 60k lines, one page explains it; above that, the skill proposes 2 to 16 modules, asks which to explain, and writes the module models in parallel with sub-agents.
- A node's `module` links it to another module's page: a ↗ mark on the map, a link in its details, and a double click. Questions open a module with `module:<id>`, and Find lists the modules.
- The checker hints at splitting a model of more than 18 nodes into modules.
- The example `examples/photo-sharing-modules`: the photo app as an overview and two modules.
- The plugin records what each `unfold` and `preview` run used in `generated.runs` of the models it built: tokens by model, the sub-agents, and an estimated cost at API list prices (`assets/prices.json`). A Stop hook counts it from Claude Code's transcripts at the end of each turn that built a model. A guide split into modules gets the total on its overview and each module's share on its own model. The page doesn't show it yet. A `preview` run records it in `runs` of the comparison's `change.json`. `BLUEPRINT_NO_USAGE=1` turns it off.

### Changed

- The line counter moved from `reconstruct` to `unfold`'s `lib/count.mjs`, so both skills count the same way. `reconstruct` installed as a plain skill now needs `unfold` next to it.
- The README is a one-page overview; the developer notes moved to `CONTRIBUTING.md`.

## [0.8.2] - 2026-12-10

### Added

- The animation view zooms and pans like the map: the zoom buttons, the + - 0 keys, Ctrl or Cmd and scroll, and a drag while zoomed in. Full screen and switching views keep the zoom. The build adds a small script to each animation that passes these events, and the page keys, from the sandboxed frame to the page.

## [0.8.1] - 2026-12-10

### Added

- `preview` supports animations. Each view shows the animations of its own model: Current from `current.json`, After and the marked view from `after.json`. The comparison treats an added, removed or changed animation as a difference, and the build reports the count.

## [0.8.0] - 2026-12-10

### Added

- Optional `animations` in the unfold model: a small HTML file that the build puts inside the page. A flow that has one shows an Animation button beside Map and Sequence (key A), in the same diagram area, with the same full screen button. It runs in a sandboxed frame with no network access and follows the page theme. Questions open it with `anim:<id>`.

### Changed

- The npm script `build` is now `build:unfold`, to match `build:preview` and `build:reconstruct`.

## [0.7.2] - 2026-09-10

### Changed

- First public release


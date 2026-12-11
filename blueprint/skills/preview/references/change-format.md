# change.json and the comparison

## Folder

```
<base>/<slug>--vs-<ref-slug>/
  current.json   the system at the baseline commit (unfold's blueprint format)
  after.json     the system with the change applied (same format)
  change.json    what was compared, and what the change does
  index.html     the page
```

`current.json` is not called `blueprint.json`, so unfold's `outdir.mjs --list` doesn't show comparisons.

## change.json

```json
{
  "kind": "pr",
  "label": "PR #42",
  "title": "Dead-letter topic for uploads",
  "url": "https://github.com/acme/photos/pull/42",
  "base": "develop",
  "baseCommit": "0a1b2c3",
  "headCommit": "4d5e6f7",
  "mergeBase": "0a1b2c3",
  "summary": "Failed upload events go to a dead-letter topic instead of retrying forever.",
  "points": ["A poison message can no longer block the uploads topic."],
  "files": ["infra/pubsub.tf", "services/worker/main.go"],
  "unrelatedFiles": 12
}
```

| Field | Meaning |
|---|---|
| `label` | Short name of the change, shown in the header: `PR #42`, a branch name, a short sha. From `resolve.mjs`. |
| `title` | PR title or commit subject. |
| `url` | Link to the PR. `http(s)` only. |
| `base`, `baseCommit`, `headCommit`, `mergeBase` | What was compared. From `resolve.mjs`. |
| `summary` | 1 or 2 sentences: what the change does to the system, not to the code. Shown first in the marked overview. |
| `points` | 2 to 4 things a reviewer must know. Shown as the overview's key points. |
| `files` | The relevant files you used. `unrelatedFiles`: how many changed files you skipped. |
| `runs` | Written by the plugin's Stop hook, not by you: what each preview run used, in the same shape as unfold's `generated.runs` (see `../unfold/references/blueprint-format.md`). Keep it when you rewrite `change.json`. |

All fields are optional; the build checks their types.

## How the comparison works

`build.mjs` compares the two blueprints by id: nodes, tables (`node.table`), edges, flows, decisions, failures, lifecycles; animations by `id`; questions by `q`, numbers by `label`, glossary by `term`; flow steps by `id`, then `title`, then position. It ignores layout (`col`, `row`, spans, edge sides, label offsets), line numbers in file references, and `generated`.

- **No difference**: the page shows the view control greyed out, with a tooltip that the change doesn't change the system.
- **Animations**: the animation files (`animations[].src`) sit in the same folder as `current.json` and `after.json`. Current shows the files `current.json` names; After and the marked view show the files `after.json` names. To change an animation, give `after.json` its own file, for example `scale-up.after.html`: the comparison sees the new `src`, and Current keeps the old animation. A change to animations alone still counts as a difference.
- **A difference**: three views. `?view=after` and `?view=marked` on the page URL open them directly; `#flow/step` links still work in each view.

## The marked view

Built from `after.json`:

- **New** parts: green halo and a NEW pill; their details say so.
- **Changed** parts: amber halo and a CHANGED pill; their details list what changed (`Concurrency: 8 → 16; label: …`).
- **Removed** parts: drawn where they were, faded and struck through, with a REMOVED pill; their edges too. Removed decisions and failures stay in the lists, titled `Removed: …`.
- Flows: a dot on the tab of a new or changed flow; new and changed steps get a note; a removed step is named in the step now in its place.
- The overview opens with "What this change does": `summary`, lists of new, changed and removed parts and flows, the link, then the system overview.

## Build checks (in addition to unfold's)

| Message | Fix |
|---|---|
| `node "x" moved to another cell` | Put it back: unchanged parts keep their cells. |
| `removed node "x" can't be shown: "y" now sits in its cell` | Move `y` to a free cell. |
| `node "x" was a worker and is now a queue` | A different part: give it a new id. |
| `marked view: layout: …` | A removed part's lines cross something; move the new parts. |
| `change.url must start with http:// or https://` | Fix the URL. |

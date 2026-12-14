# Blueprint format (schema 1)

The blueprint is one JSON object. `assets/blueprint.schema.json` is the JSON Schema; `examples/photo-sharing-unfold/blueprint.json` in the repository is a complete example.

Text fields support a small markdown subset: `` `code` ``, `**bold**`, `[label](https://…)`, blank-line paragraphs, and `- ` bullet lines. HTML is escaped.

## Top level

| Field | Required | Meaning |
|---|---|---|
| `schema` | no | Always `1`. |
| `title` | yes | Page heading, for example "Billing: how invoices get made". |
| `tag` | no | Short eyebrow before the title, for example a ticket key or "DRAFT". |
| `subtitle` | no | One plain sentence under the title, at most about 15 words: what the system does for its users, as a colleague would say it. "Turns each uploaded photo into thumbnails and cleans up the ones nobody kept", not "Upload API → queue → worker → store: event-driven thumbnail pipeline". Lists and indexes of blueprints show it as the guide's summary. |
| `accent` | no | The page's accent colour: `green` (the default), `blue`, `red`, `purple`, `pink`, `orange`, `teal`, `indigo` or `gray`. Each one is tuned for both themes. `build.mjs --color <name>` overrides it. In a guide split into modules, only the overview blueprint's counts. |
| `generated` | no | Provenance: `date`, `commit`, `branch`, `basis` (how you built it), `evidence` (`code` or `public-sources`, see below), `sources` (list of strings or `{label, url}`). `runs` is written by the plugin, see below. |
| `repo` | no | `{url, ref}` turns file references into links (GitHub-style `/blob/<ref>/<path>#L<line>`). For other hosts give `fileUrl` with `{ref}`, `{path}` and `{line}` placeholders. |
| `layout` | no | Grid overrides: `cellW` (200), `cellH` (88), `gapX` (88), `gapY` (56), `pad` (48). Raise `gapX` if many labels sit in vertical gutters. |
| `states` | no | Edge colours, see below. Default: data (blue) and control (gray, dashed). |
| `zones` | no | Background groups, see below. |
| `overview` | no | `{title, text, points, files, tab}` for the first tab, see below. `false` removes the overview tab. |
| `modules` | no | Only in the overview blueprint of a guide split into modules, see below. |
| `nodes` | yes | Components, see below. |
| `edges` | no | Connections, see below. |
| `flows` | no | Walkthroughs, see below. |
| `decisions` | no | Why it is built this way, see below. |
| `failures` | no | What happens when a part fails, see below. |
| `lifecycles` | no | How a status column changes, see below. |
| `questions` | no | Questions a newcomer asks, with answers, see below. |
| `animations` | no | Optional HTML illustrations of a flow, see below. |
| `access` | no | Access matrix tab, see below. |
| `numbers` | no | `[{label, value, why, source}]`: the numbers that explain behaviour. |
| `glossary` | no | `[{term, meaning}]`. |
| `caveats` | no | List of strings: disagreements, gaps, things to check. |
| `covers` | no | List of strings: what the design document names. The checker warns about each item the blueprint doesn't mention. See `full-depth.md`. |
| `badgesLabel` | no | Label of the toggle that shows node badges, for example "Show auth checks". |

## Grid

Nodes sit on a grid of cells. `col` and `row` start at 0. A node can span cells with `colSpan` and `rowSpan`. Two nodes can't share a cell. Edges run through the gutters between cells, so leave a gap rather than crowding.

A good default for 8 to 14 nodes is 4 or 5 columns and 4 to 6 rows:

- column 0: people and clients (actors, UIs, devices)
- middle columns: services, workers, jobs, queues
- last column: databases, caches, buckets and external services

A store with tables needs about 52 px plus 26 px a table. With the default cell height that is `rowSpan` 2 for up to 5 tables and `rowSpan` 3 for up to 8.

## states

```json
"states": [
  { "id": "sensitive", "label": "Personal data", "color": "red" },
  { "id": "meta", "label": "Metadata and events", "color": "blue" },
  { "id": "control", "label": "Triggers and config", "color": "gray", "dashed": true }
]
```

Colours: `red`, `orange`, `amber`, `green`, `teal`, `blue`, `purple`, `pink`, `gray`. Each has a light and a dark variant. Use 2 to 4 states. Pick a split that matters for this system: sensitive versus not, sync versus async, read versus write.

## zones

```json
{ "id": "cluster", "label": "Kubernetes · one per region", "col": 1, "row": 1, "colSpan": 3, "rowSpan": 3, "style": "dashed" }
```

A zone draws behind the cells it covers. Use `"style": "dashed"` for managed or third-party areas. Zones must not overlap each other.

## overview

```json
"overview": {
  "title": "Upload once, process in the background, serve from the CDN",
  "text": "2 or 3 short paragraphs on how the whole holds together.",
  "points": ["Photo bytes never pass through the API.", "The photos row is the source of truth."],
  "files": [{ "path": "services/api/routes/uploads.ts", "line": 42, "note": "where an upload starts" }]
}
```

- `points`: the 3 to 5 key ideas a reader must hold to understand the system. The page numbers them.
- `files`: 2 to 4 places to start reading the code.

## nodes

```json
{
  "id": "worker",
  "kind": "worker",
  "title": "Thumbnail worker",
  "subtitle": "consumes uploads topic",
  "meta": "concurrency 8",
  "lines": ["POST /uploads"],
  "col": 2, "row": 2, "colSpan": 1, "rowSpan": 1,
  "external": false,
  "inferred": false,
  "eyebrow": "WORKER",
  "badges": ["auth"],
  "detail": { … },
  "tables": [ … ]
}
```

- `id`: letters, digits, `_` and `-`. No dots.
- `kind`: `actor`, `ui`, `device`, `service`, `api`, `worker`, `job`, `function`, `queue`, `store`, `cache`, `bucket`, `search`, `external`. `store`, `cache`, `bucket` and `search` draw as cylinders. `kind` also sets the small label above the title; `eyebrow` overrides it.
- `title`: about 24 characters fit in one cell. Wider nodes fit more.
- `subtitle`, `meta`, `lines`: extra lines while space lasts. `meta` and `lines` use a monospace font; use them for routes, schedules and counts.
- `external: true`: dashed outline, for anything outside the system.
- `inferred: true`: amber "?" marker and a "not verified" note in the panel.
- `badges`: small pills shown when the user turns on the badges toggle. Use them for one cross-cutting concern, such as where auth checks happen.
- `module`: only in a guide split into modules. The id of another module that this node stands for (in the overview) or that explains it (in a module). The node gets a ↗ mark, its panel links to that module's page, and a double click opens it. Such a node needs no `files`: its module cites them.

### detail

Shown when someone clicks the node. Edges and tables take the same object.

```json
"detail": {
  "summary": "What it does and why, in 1 to 3 sentences.",
  "points": ["One fact per bullet."],
  "callout": { "tone": "warn", "text": "A gotcha." },
  "facts": [{ "label": "Concurrency", "value": "8", "source": "cmd/worker/main.go:27" }],
  "files": [{ "path": "cmd/worker/main.go", "line": 27, "note": "entry point" }],
  "decisions": ["events-not-polling"],
  "links": [{ "label": "Runbook", "url": "https://…" }]
}
```

Callout tones: `info`, `warn`, `ok`, `unverified`.

`decisions` takes decision ids or refs (see below), which show as links. Plain strings still work and show as labels.

### tables

Tables of a store node. An edge points at a table with `"<node>.<table>"`.

```json
{ "id": "photos", "name": "photos", "tag": "core", "inferred": false,
  "detail": { "summary": "…" },
  "columns": [{ "name": "status", "type": "text", "note": "pending, ready" }] }
```

`tag` is a short uppercase label at the right of the row, for example `PII`, `APPEND`, `90 DAYS`. List only the columns that explain the flows.

## edges

```json
{ "id": "worker_photos", "from": "worker", "to": "db.photos", "state": "meta",
  "label": "set ready", "bidirectional": false, "inferred": false,
  "fromSide": "right", "toSide": "left", "labelAt": 0.5, "labelDx": 0, "labelDy": 0,
  "detail": { … } }
```

- `from`, `to`: a node id, or `node.table`. Table ends attach on the left or right side.
- `label`: a verb phrase of at most 28 characters. Put more in `detail`.
- `bidirectional`: arrows at both ends, for request and response.
- `fromSide`, `toSide`: `left`, `right`, `top` or `bottom`. Leave them out and the router picks. Set them only to fix a layout warning.
- `labelAt`: where the label sits along the line, 0 to 1. `labelDx`, `labelDy` nudge it in pixels.

## flows

```json
{
  "id": "upload",
  "title": "Upload a photo",
  "summary": "From tap to thumbnail, 6 steps",
  "steps": [
    { "title": "The app asks for an upload URL",
      "text": "Why this step exists, in 1 to 3 sentences.",
      "edges": ["app_api"],
      "nodes": [],
      "tables": ["db.photos"],
      "files": [{ "path": "services/api/routes/uploads.ts", "line": 42 }],
      "callout": { "tone": "ok", "text": "…" } }
  ]
}
```

A step highlights its edges, their end nodes and tables, plus any extra `nodes` and `tables`. List the edges in the order they happen: the sequence view draws them in that order, and the page lists them under "What moves". `files` shows where in the code the step happens. Flow id `overview` is reserved. The page supports links to a step: `index.html#upload/3`.

On the map, a flow shows every line it uses, with the number of the step that uses it, and the current step in full colour.

## decisions

```json
{ "id": "direct-upload", "title": "Upload straight to storage",
  "why": "Photos are up to 25 MB. Sending them through the API would tie up API replicas for the whole upload.",
  "alternatives": ["Stream the upload through the API"],
  "cost": "The API can't inspect the bytes, so moderation runs after the upload.",
  "nodes": ["app", "api", "bucket"], "edges": ["app_bucket"], "tables": [],
  "source": "docs/design/photo-pipeline.md", "inferred": false, "ref": "D4" }
```

`ref` is the design document's id for the decision, shown before its title. A list folds more ids into this entry: `["D4", "D9"]` shows as D4 and says it also covers D9. Refs are unique across decisions.

At summary depth, the 2 to 5 choices that shaped the design. `why` is required in practice: a decision without its reason explains nothing. `nodes`, `edges` and `tables` are the parts it shaped; the page highlights them when someone opens the decision.

## failures

```json
{ "id": "moderation-down", "title": "The moderation API is down",
  "effect": "New photos stay `pending`. Existing photos are not affected.",
  "recovery": "The worker retries 3 times, then leaves the message for redelivery.",
  "detect": "The age of the oldest unacked message grows.",
  "nodes": ["moderation", "worker"], "edges": ["worker_mod"],
  "source": "services/worker/moderation.go:20", "inferred": false }
```

What happens when a part fails: at least one for each external dependency and queue. `effect` says what the user or the system sees. `recovery` says how it gets back to normal, or that nothing does. `detect` says how someone notices. The page draws the parts involved in red, as broken lines.

## lifecycles

```json
{ "id": "photo-status", "title": "Photo status", "table": "db.photos", "column": "status",
  "text": "Optional intro.",
  "states": [{ "id": "pending", "tone": "info" }, { "id": "ready", "tone": "ok" }, { "id": "rejected", "tone": "warn" }],
  "transitions": [{ "from": "pending", "to": "ready", "label": "moderation passes", "by": "worker_photos" }] }
```

How a status column changes. State tones: `info`, `ok`, `warn`, `muted`. `by` is the node or edge that makes the change. The lifecycle shows in the Reference panel and in the details of its table.

## questions

```json
{ "q": "How does the app know a photo is ready?",
  "a": "It polls `GET /photos/:id` until `status` is `ready`.",
  "show": "upload/6" }
```

3 to 6 questions a newcomer asks, shown on the overview. `show` opens the answer on the page: a flow id, `flow/step` (from 1), or `node:<id>`, `table:<node>.<table>`, `edge:<id>`, `decision:<id>`, `failure:<id>`, `anim:<id>`, or `module:<id>` in a guide split into modules, which opens that module's page.

## animations

```json
"animations": [
  { "id": "scale-up", "title": "Scaling up the workers", "src": "scale-up.html", "flows": ["busy-day"] }
]
```

Most blueprints have none. Add one only when a scenario is about movement over time that the map and the sequence can't show, for example work moving between workers. The page then shows an **Animation** button beside Map and Sequence on the flows in `flows`, and the key A switches to it. The animation fills the diagram area and has the same zoom, pan and full screen controls as the map.

- `src`: an `.html` file next to the blueprint, or in a folder under it. The build puts the file inside the page, so the page stays one file. Over 500 KB warns, over 2 MB fails.
- `flows`: the flows that show it. Leave it out to show it on the overview. A flow shows at most one animation.
- It runs in a sandboxed frame with no network access: inline its styles and scripts, and use no CDN, font or image URL. The build warns about a network reference and scans the file for secrets like the blueprint.
- Make it play on its own and loop; the reader has no controls for it. Respect `prefers-reduced-motion`.
- The build adds a small script to the file that passes the wheel, a drag while zoomed in, and key presses to the page, so the reader can zoom, pan and step from inside the frame. Don't stop these events in the animation, and don't use the page's keys (arrows, Space, A, S, F, P, +, -, 0, 1 to 9) for anything else.
- The page sends its theme when the frame loads and when the reader switches it. Follow it with `addEventListener("message", (e) => { if (e.data && e.data.type === "blueprint-theme") document.documentElement.dataset.theme = e.data.theme; })`, and style both themes.
- A question opens it with `"show": "anim:<id>"`.

## access

```json
"access": {
  "tab": "Access",
  "title": "Who can do what",
  "text": "Optional intro.",
  "columns": ["Viewer", "Editor", "Admin"],
  "rows": [{ "label": "Remove a photo", "cells": ["no", "no", "yes"] }],
  "note": "Optional footnote."
}
```

`yes` shows a tick, `no` shows a dash, anything else shows as text.

## modules

A guide to a big system splits into modules: an overview page of how the modules fit together, and one page per module. Each page is a normal blueprint. A sidebar on every page links them; a guide with one blueprint has no sidebar.

```
<guide folder>/
  blueprint.json                 the overview blueprint, with "modules"
  index.html
  modules/
    billing/blueprint.json       one blueprint per module, a full blueprint of its own
    billing/index.html
    search/blueprint.json
    search/index.html
```

The overview blueprint lists the modules:

```json
"modules": [
  { "id": "billing", "title": "Billing", "summary": "Usage to invoices to payments", "paths": ["services/billing"] },
  { "id": "search", "title": "Search", "summary": "Indexing and queries", "paths": ["services/search", "jobs/reindex"] }
]
```

- `id`: kebab case, the folder name under `modules/`. 2 to 16 modules.
- `summary`: one line, shown in the sidebar.
- `paths`: the repo-relative paths of the module's code. A refresh diffs them to find the modules that changed.

The overview blueprint's nodes are the modules, with `"module": "<id>"`, plus what they share: the actors, the shared stores and the external services. Its flows are the scenarios that cross modules; each module's own flows go in its blueprint. A module blueprint has no `modules` of its own, and links to another module with a node's `module` or a `module:<id>` target.

Build from the overview blueprint, or from any module blueprint: the build checks and renders every blueprint of the guide together. Messages from a module start with `[<id>]`. The pages go beside their blueprints, so the links between them hold; move or publish the whole folder.

## generated.evidence

What the facts were checked against. Leave it out (or `"code"`) for a blueprint built from a repository. `"public-sources"` marks a blueprint that the `research` skill built from published documents, with no access to the code:

- Each `generated.sources` entry is `{label, url}`, and the label starts with the source's id from the research dossier: `"S3 · Engineering blog: How we deliver messages (2023)"`.
- A node cites its sources with `detail.links` (`{label: "S3 · …", url}`), not `files`. The checker warns about a node, actor aside, that links no source and is not `inferred`, and about a decision or failure with no `source` that is not `inferred`. A `source` names the ids: `"S3, S7"`.
- `facts[].source` and `numbers[].source` name the ids too, with the date when it matters: `"S3 (2023)"`.
- No `commit` or `branch`: the blueprint isn't tied to a repository, even when it is built inside one. The checker rejects them. `date` is the research date, and a refresh looks for newer sources, not a diff.
- No `files` or `overview.files`: there is no code to point at.
- The page says "Not stated by a source" where a code blueprint says "Not verified in code", and its Sources panel says the blueprint comes from published sources only.

## generated.runs

The Claude Code plugin's Stop hook writes this; don't write it yourself. The skills installed on their own, or in another agent, record nothing. At the end of each turn that built the blueprint, it records what the unfold run used, counted from Claude Code's transcripts: from the `/blueprint:unfold` command (or the Skill call) to the end of that turn, sub-agents included. Then it builds the run's pages again, each to the same path, so that the Sources tab shows, under Generated, the models of the latest run, the one that wrote the most first. The page shows nothing else from it.

```json
"runs": [{
  "id": "4f1c…", "started": "2026-12-10T10:00:00Z", "ended": "2026-12-10T10:24:00Z",
  "models": { "claude-opus-5-5": { "requests": 70, "input": 148, "output": 80013, "cacheWrite5m": 0, "cacheWrite1h": 249137, "cacheRead": 12538462 } },
  "subagents": 0, "costUsd": 6.1, "prices": "2026-11"
}]
```

- Each run keeps one entry: a run that builds several times updates it. A refresh is a new run and a new entry.
- `costUsd` is an estimate at the API list prices in `assets/prices.json`, named by `prices`. Subscription plans don't bill per token, and Bedrock and Vertex AI price differently. A model the table doesn't know is listed in `unpriced` and left out of the cost.
- In a guide split into modules, the overview blueprint gets the whole run, with each module's share in `modules`. Each module blueprint gets its own share, from the sub-agent that wrote it, with `"share": "module"`.
- A `preview` run records in `runs` of its `change.json` instead, in the same shape, and leaves `current.json` and `after.json` alone.
- Set `BLUEPRINT_NO_USAGE=1` to turn it off. Installed as a plain skill, without the plugin's hooks, nothing is recorded.


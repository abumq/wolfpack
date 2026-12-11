# Research dossier format

The dossier (`research.md`) is what the `research` skill hands to the `unfold` skill. It is a design document in which every line says how sure it is and what it rests on. `scripts/check.mjs` checks it. `examples/photo-sharing-research/research.md` in the repository is a complete example.

The dossier is also the record a reader checks the page against, so keep it next to the blueprint.

## Shape

```markdown
<!-- blueprint:research dossier -->
# Photo uploads at Example Photos: research dossier

- **Researched:** 2026-12-11
- **Question:** How does an uploaded photo become a thumbnail, and why is it built that way?
- **Scope:** upload and processing. Out of scope: feeds, search.
- **Audience:** engineers new to the area
- **Era:** the design as of 2024, from S1 and S3. S2 describes the 2019 design.

## Sources
## Components
## Data
## Flows
## Decisions
## Failures
## Numbers
## Conflicts
## Gaps
```

The first line is the marker; unfold uses it to know that the document is a dossier, with no code behind it. `Sources`, `Components`, `Flows` and `Gaps` are required. Leave out other sections that the sources say nothing about, and say so in `Gaps`.

## Sources

One table. Every source you cite, and only those.

```markdown
| id | title | publisher | date | tier | url |
|---|---|---|---|---|---|
| S1 | How uploads work | Example Photos Engineering | 2024-03 | 1 | https://engineering.example.com/uploads |
| S2 | Scaling thumbnails (talk) | ExampleConf, by an Example Photos engineer | 2019-06 | 1 | https://exampleconf.example.org/talks/42 |
| S3 | Example Photos rebuilds its media pipeline | Tech news site, interview | 2024-05 | 2 | https://news.example.net/media-pipeline |
```

- `id`: `S1`, `S2`, … in the order you found them.
- `date`: `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, when it was published. Designs change, so the date says which era a claim describes.
  - A post that was updated later: `2017-12 (updated 2020-06)`. The facts keep the era they describe; say "as of 2017" in a claim the update didn't change.
  - A docs page that shows no date: `read 2026-12`, the month you read it. It counts as current.
- `publisher`: who stands behind the content, not who hosts it. An Example Photos engineer's talk on a conference site has Example Photos as its publisher and is tier 1; name the host in the title.
- `tier`: see `sources.md`. 1 is primary (the system's owner), 2 is credible secondary, 3 is community.

## Claims

The sections `Components`, `Data`, `Decisions`, `Failures` and `Numbers` hold claims, one per bullet, each with an id, a status and what it rests on in the final parentheses:

```markdown
- C1 [V] The upload API hands the app a signed URL; the photo goes straight to object storage. (S1, S3)
- C2 [V] As of 2019, thumbnails were made by a pool of workers reading a queue. (S2)
- C7 [I] The workers likely read the same queue today. (from C2, S1: S1 still names "the thumbnail queue" in 2024 but doesn't describe the consumer)
```

| Status | Means | Rests on |
|---|---|---|
| `[V]` verified | A source states it. | Source ids. At least one tier 1 source, or two tier 2 sources from different publishers. A tier 3 source alone never verifies. |
| `[I]` inferred | It follows from verified facts, but no source states it. | `from` the claims or sources it follows from, a colon, and the reasoning. |

What the sources don't settle is not a claim: it goes in `Gaps`. No parentheses inside the final citation. A dated fact, such as an incident, names its date in the text ("On 2021-01-04 …"); the checker then doesn't ask for "as of".

- **Components**: the moving parts and the external services. Name each as the sources name it. Say what it does, not how you imagine it is built.
- **Data**: stores, what they hold, keys and statuses the sources name.
- **Decisions**: a choice and the reason the sources give for it, and the alternatives and the cost whenever the sources give them. A reason no source gives is `[I]` or a gap.
- **Failures**: what the sources say happens when a part fails: what users saw (effect), how it recovered or was fixed (recovery), and how it was noticed (detect), each when the sources say it. Postmortems, retries, fallbacks, degraded modes.

Write into the claim everything the blueprint will show. unfold fills a decision's `alternatives` and `cost`, and a failure's `recovery` and `detect`, only from the dossier: what isn't in a claim stays out of the page. Several claims for one decision or failure are fine.
- **Numbers**: scale, latency, limits, counts, with the date: numbers age fastest.

## Flows

One `### F<n> Title` per scenario, then numbered steps in order, each ending with the claims it rests on:

```markdown
### F1 Upload a photo
1. The app asks the upload API for an upload URL. (C1)
2. The app sends the photo straight to object storage. (C1, C3)
3. A worker makes the thumbnails. (C2, C7)
```

A step cites claims, not sources: the claims carry the sources and the status. A step that rests only on `[I]` claims is inferred. Where the order between two steps is unknown, say so in the step and add a gap; don't pick an order.

## Conflicts

One bullet per disagreement: what each source says, their ids and dates, and which the dossier follows and why. Usually the newer primary source wins; an older one then describes an earlier era, not an error. A source that contradicts itself ("about 16 million", then "tens of millions") is a conflict too, naming that one source.

```markdown
- S2 (2019) says thumbnails are made on upload; S1 (2024) says they are made on first view. The dossier follows S1, the newer primary source.
```

## Gaps

What the reader would want to know that no reliable source says, with where you looked:

```markdown
- G1 [?] Which queue technology carries the upload events. Searched: the engineering blog, the 2019 and 2023 conference talks, the docs. None names it.
```

A gap is a finding, not a failure. It tells the reader where the public record ends. List only gaps inside the scope; the `Scope` line already says what is out of it.

## Into the blueprint

unfold writes the blueprint from the dossier as `references/blueprint-format.md` says under `generated.evidence`. In short:

| Dossier | Blueprint |
|---|---|
| A `[V]` component or store | A node, with `detail.links` to each of its sources (`"S1 · How uploads work"`) and facts whose `source` names the ids. |
| An `[I]` component | A node with `"inferred": true` and the reasoning in `detail.summary` or a point. |
| A gap about a part | No node. A caveat, and a question when a newcomer would ask it. Never a made-up part to complete the map. |
| A flow step | A step whose text keeps the hedges of its claims; its edges are `"inferred": true` when its claims are. |
| A claim that two parts talk | An edge, `"inferred": true` when the claim is `[I]` or only older sources state it. An edge no flow uses is fine: leave the checker's hint rather than make up a flow for it. |
| Decisions, failures | `decisions` and `failures` with only the fields their claims give: leave `alternatives`, `cost`, `recovery` or `detect` out when no claim says it. `source` names the source ids (for `[I]`, the sources it was inferred from), and `"inferred": true` for `[I]`. |
| Conflicts, gaps, the era | `caveats`, one each, starting "Conflict:", "Unknown:" or "Era:". |
| Sources | `generated.sources`, `{label: "S1 · title (publisher, date)", url}`. |
| The header | `generated.evidence: "public-sources"`, `generated.basis`, `generated.date` (the `Researched` date), `tag: "RESEARCH"`. No `generated.commit` or `generated.branch`. |

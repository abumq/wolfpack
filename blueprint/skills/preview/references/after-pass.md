# The After pass

The After blueprint is the Current blueprint with the change applied. It is a small pass: you start from a blueprint that already explains the system, and you change only what the diff changes. The comparison is by id, so every edit you make shows up as a change on the page. An edit that isn't a real change is noise.

## 1. Pick the relevant files

From `resolve.mjs`'s `files` (path, status A/M/D/R, adds, dels):

| A file is relevant when | Example |
|---|---|
| The Current blueprint cites it (`detail.files`, step `files`, `overview.files`, `source` fields). | `services/worker/main.go` |
| It sits in a folder or package a cited file sits in. | `services/worker/batch.go` (new) |
| It is deploy config for a part on the map: Helm values, Kubernetes manifests, Terraform or OpenTofu, CI schedules. | `infra/pubsub.tf` |
| It is a migration that touches a table on the map. | `migrations/0042_photos_add_hash.up.sql` |
| It names something on the map: a table, route, topic, queue, job, env var or external service. Search the diff for the names. | `grep -n uploads-topic` |

Skip tests, fixtures, generated code, lock files and docs, unless a doc is a design note for the change: read it, it gives you the why.

When the change is large and touches much of the subject, say so to the user and keep to the subject's files; don't grow the subject.

## 2. Read the change

`git diff <mergeBase> <headCommit> -- <relevant files>` first. Then read files in the head worktree where the diff isn't enough: the function around a hunk, a new file in full, a config the code reads.

For each hunk, ask which layer of the blueprint it touches:

| The diff… | Change in after.json |
|---|---|
| adds a process, job, consumer, queue, bucket, external call | a new node (free cell) and its edges |
| removes one | delete the node, its edges, and references to it in flows, decisions, failures, questions |
| adds or drops a table, or a column that a flow or lifecycle uses | the store's `tables`, `columns`, lifecycles |
| changes a call, a read or a write between parts | the edge: add, delete, or change `label`/`state`/`detail` |
| changes replicas, concurrency, schedules, limits, timeouts, retries, TTLs | the node's `meta` and `detail.facts`, and `numbers` |
| changes the order or the branches of a flow | the flow's steps: add, remove, reorder, rewrite |
| adds retries, a dead-letter queue, a fallback, an alert, or removes one | `failures` (`recovery`, `detect`, `effect`) |
| comes with a reason: PR description, design note, commit message, code comment | `decisions` (new, or a changed `why`/`cost`) |
| changes roles or permission checks | `access`, node `badges` |
| adds a term a newcomer won't know | `glossary` |

For a PR, read its description (`gh pr view <n>`): it often gives the reason. A reason you can't find is not invented: leave the decision out, or mark it inferred.

## 3. Edit with the comparison in mind

- **Keep ids.** A part that still exists keeps its id, even if renamed. A different part never takes an old id.
- **Keep cells.** Don't move unchanged parts. Put new parts in free cells; widen the grid (a new column or row) rather than shuffle. Never put a new part in a removed part's cell: the marked view draws removed parts where they were.
- **Keep wording.** Don't rewrite text the change doesn't touch: every rewording shows as "changed".
- **Keep step titles** of steps that still exist, unless their meaning changed. Steps are matched by `id`, then title, then position. Give steps an `id` when you reorder or insert them, so the match is right.
- **Line numbers** may change freely; the comparison ignores them. Update them to the head.
- **Overview.** Update `overview.text` and `points` only when the change alters how the whole holds together. The page writes its own "What this change does" section from `change.json`.

## 4. Check before building

- Every new node, edge, table, number, decision and failure cites a head file, or is `"inferred": true`.
- Every removed part is also gone from flows, decisions, failures, lifecycles and questions (the checker reports what remains).
- `generated.commit` is the head commit.

# workon

Agree on what "done" means, then get there with evidence. Works in any git repository.

- **`/workon:start`** takes an idea, a spec, an issue, an error or a [blueprint](../blueprint) and turns it into inspected, proven code.
- **`/workon:research`** shapes a big feature first: it compares directions with you, designs the one you pick, and cuts it into milestones for `/workon:start`.

## Install

```text
/plugin marketplace add abumq/wolfpack
/plugin install workon@wolfpack
```

It needs Claude Code and git. Optional: the [GitHub CLI](https://cli.github.com) for issues and pull requests, and Node 18+ for reading blueprints.

If you use Claude Code's sandbox, allow writes to `~/.workon` and exempt `git worktree`.

## Start

```text
/workon:start let people export their reports as CSV
/workon:start docs/offline-mode.md end=pr
/workon:start https://github.com/you/app/issues/123
/workon:start .blueprint/uploads/blueprint.json retry failed uploads
/workon:start csv-export
```

The last one continues a task by name.

1. **Frame.** Writes the goal and a short "done when" list.
2. **Map.** Explores the code the task touches.
3. **Propose.** Plans the work in slices, and has a critic try to break the plan. **Nothing is built until you say yes.**
4. **Build.** One slice at a time, one commit each. A separate inspector goes over every commit.
5. **Prove.** Collects evidence for each "done when" item, and gives you steps for the ones only you can check.
6. **Hand over.** Leaves the work the way you asked.

Small jobs skip the map and the critic.

| Option | |
|---|---|
| `end=keep` | Leave the changes uncommitted |
| `end=commit` | Leave a local branch |
| `end=pr` | Open one draft pull request |
| `end=stack` | Open a draft pull request per slice |
| `slice=<lines>` | Aim for this many changed lines per slice (400) |
| `base=<branch>` | Build on this branch |
| `milestone=<n>` | Build this milestone of a researched feature |
| `here` | Work in your current checkout, not a worktree |
| `plan-only` | Stop after the proposal |

It pushes only with `end=pr` or `end=stack`, and commits and pull requests carry no AI credits.

## Research

```text
/workon:research offline mode with sync
/workon:research issue 87 with=docs/prd.md
/workon:research blueprints/slack-delivery/blueprint.json something like this for our chat
```

You get two or three directions to choose from, then a design to talk through, then a roadmap. After that, each `/workon:start <task>` builds the next milestone, and checks first that the design still fits the code.

## Blueprints

Give either command a `blueprint.json`, or the folder it's in. What it's used for depends on what it describes:

| The blueprint shows | It's used as |
|---|---|
| This repository's code, from `/blueprint:unfold` | A **map**: a head start on finding the way around. Files that changed since are checked again. |
| Something not built here yet, such as an unfolded design or a preview's `after.json` | A **target**: its flows become the "done when" list, and its decisions are settled. |
| Another system, from `/blueprint:research` | A **reference**: ideas to borrow where they fit. |

It works the other way too: `/blueprint:unfold` can turn a workon design into an interactive page.

To see what the agents read:

```bash
node scripts/blueprint-brief.mjs path/to/blueprint.json --repo .
```

## Notebooks

Each task keeps its notes in `~/.workon/<repository>/<task>/`: the brief, the map, the plan, what was built and what was found. Nothing goes into your repository. Any session can continue from a notebook, and you can delete it when you're finished.

## Agents

| | | Model |
|---|---|---|
| `mapper` | explores the code | Sonnet |
| `architect` | directions, designs and plans | Opus |
| `critic` | tries to break them | Opus |
| `builder` | code and tests | your session's model |
| `inspector` | looks for bugs in each commit | Opus |

Change `model` or `effort` in `agents/` if you want to spend more or less.

## License

[MIT](LICENSE)

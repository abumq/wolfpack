# The notebook

Every task has a notebook at `~/.workon/<repository>/<task>/`, outside the repository so nothing gets committed by accident. If two repositories share a folder name, add the parent folder's name to one of them. Give agents full paths.

The test of a good notebook: someone who never saw this conversation can open it tomorrow and carry on.

- `brief.md`: what we're trying to achieve. The only place where the goal is defined.
- `progress.md`: where we are, and the decisions made on the way.
- `blueprint.md`: the readable form of a blueprint, if one was given.
- `terrain.md`: the mapper's map.
- `plan.md`, `critique.md`: the architect's plan, and the critic's view of it.
- `decisions.md`: what the supervisor decided, and what it passed to the user.
- `slice-N.md`, `slice-N-findings.md`: what the builder did, and what the inspector found.
- `handover.md`: how it ended.
- For research: `directions.md`, `design.md`, `roadmap.md`. Each milestone then gets a notebook of its own inside, `m1/`, `m2/` and so on.

Each file has one writer. You write `brief.md`, `progress.md`, `roadmap.md` and `handover.md`.

## brief.md

```markdown
# <Title>

**Goal:** <one sentence: who can do what that they couldn't before>
**From:** <where the task came from; the role of any blueprint>

## Done when
1. <something a person could watch being true>
2. <…> *(assumed)*

## Not part of this
- <…>

## Limits
- <things that must stay true: compatibility, privacy, cost, a deadline>

## In the user's words
<the original request, and each answer they gave, with its date>
```

Number the done-when items once and never reuse a number, because the plan and the handover refer to them.

## progress.md

```markdown
# Progress: <title>

**Now:** <the very next action, and who or what it waits for>

- Checkout: <path>
- Branch: <name>, from <base> at <commit>
- Leaves behind: <keep | commit | pr | stack | not decided>

## Slices
1. <title>: <not started | building, in <checkout> | waiting for <answer> | commit abc1234>

## Notes
- <date>: <a decision, detour or surprise, and the reason>
```

Rewrite "Now" whenever it stops being true: when a slice starts, lands or settles, and always before you wait for the user. When the user says that something is released, checked or put off, note it here at once, also after the handover, and correct `handover.md` if it says otherwise. Other sessions only see what's written down. If this file and git disagree, believe git.

## roadmap.md

```markdown
# Roadmap: <title>

Design: design.md, written against <commit>

1. **<Milestone>**: <what people can do after it>
   Needs: <nothing, or earlier numbers>. State: <waiting | building | built, on <branch> | merged | look again>
```

"Look again" means that a later discovery changed something the milestone relies on.

## handover.md

```markdown
# Handover: <title>

<Two or three sentences: what works now that didn't before.>

## Evidence
| # | Done when | Evidence |
|---|---|---|
| 1 | <…> | <test name, or command and result> |
| 2 | <…> | **For you to check:** <steps, and what you should see> |

## Decided for you
- <each decision that shapes the result, why, and how to undo it. Guesses first.>

## Worth knowing
<Choices made, things left out on purpose, findings that stayed open, checks that couldn't run, anything that must happen in a certain order when it goes live.>

## Where it is
<Branch, commits, pull requests, checkout, and the commands to clean up.>
```

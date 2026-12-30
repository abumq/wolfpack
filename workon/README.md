# workon

Agree on what "done" means, then get there with evidence. Works in any git repository.

- **`/workon:start`** takes an idea, a spec, an issue, an error or a [blueprint](../blueprint) and turns it into inspected, proven code.
- **`/workon:research`** shapes a big feature first: it compares directions with you, designs the one you pick, and cuts it into milestones for `/workon:start`.
- **`/workon:status`** catches you up when you come back: what needs you, what's worth a look, and what's fine.

## Install

```text
/plugin marketplace add abumq/wolfpack
/plugin install workon@wolfpack
```

It needs Claude Code and git. Optional: the [GitHub CLI](https://cli.github.com) for issues and pull requests, and Node 18+ for reading blueprints, sending pings, and letting `/workon:status` read what you said in other sessions.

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
4. **Build.** One commit per slice, with independent slices built side by side. An inspector goes over every commit, and a supervisor checks that the work is still heading for the goal.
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
| `builders=<n>` | Build at most this many slices at once (3); `1` for one at a time |
| `here` | Work in your current checkout, not a worktree |
| `plan-only` | Stop after the proposal |

It pushes only with `end=pr` or `end=stack`, and commits and pull requests carry no AI credits.

## The supervisor

After you approve the proposal, the team takes its questions to a supervisor and not to you. It decides from your brief, the plan, the code and the project's rules, and keeps a record. The handover lists what it decided for you.

Some things always come to you: changes to the goal, deleting data, spending money, publishing, weaker security, new services, and anything that needs a secret or your taste. While you're being asked, the work that doesn't depend on the answer carries on.

### Pings

To hear about it when you're away, name a command that sends a message from its standard input, in `~/.workon/config.json`. For Slack or Discord with [fox](https://github.com/abumq/fox#ping) 1.3.0 or later:

```json
{ "ping": ["fox", "ping"] }
```

You get a ping when a proposal is ready, a question needs you, or the task is finished or stuck. Pings go one way. Without this file, workon uses Claude Code's own notifications.

To check the setting without sending anything:

```bash
node scripts/ping.mjs --check
```

### Answering from Slack

With [`fox ask`](https://github.com/abumq/fox#ask) (fox 1.2.0 or later), low-risk questions arrive in Slack as buttons, and your click goes back to the supervisor:

```json
{
  "ping": ["fox", "ping"],
  "ask": ["fox", "ask"]
}
```

`fox ask` needs some setup in Slack, which its README explains. It asks at fox's default Slack destination; add `"--dest", "<name>"` to use another. If it isn't ready or doesn't answer, you get an ordinary ping and answer in the session.

**Risky and security decisions can't be answered from Slack.** For those you only get a ping, and you answer in the Claude session. That covers security, privacy, secrets, deleting or rewriting data, money, publishing, changes to the goal, and approving the proposal. When it isn't clear, it counts as risky.

The supervisor labels each question, and `scripts/ask.mjs` refuses any that isn't labelled low-risk, or that mentions things like deleting, deploying or passwords. This guards against mistakes; it isn't a security boundary, because Claude runs with your access. Keep using Claude Code's permission prompts for that.

## Status

```text
/workon:status
/workon:status csv-export
```

Shows every task, or the one you name (a repository works too), in three groups:

- **Needs you:** open questions, proposals waiting for a yes, work that seems to have stopped, and results to check or merge.
- **Worth a look:** decisions the supervisor wasn't sure about, and notes that don't match git.
- **Fine:** everything else.

Each point is one sentence. Ask about one to get the details.

It reads the notebooks, git, and what you said in the last week's workon sessions, from Claude Code's transcripts on your machine. It changes nothing. Answer a question in the session that's running the task, or continue the task with `/workon:start <task>` if that session is gone.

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
| `supervisor` | answers the team's questions, keeps the work on course | Opus |

Change `model` or `effort` in `agents/` if you want to spend more or less.

## License

[MIT](LICENSE)

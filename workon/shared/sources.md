# Sources

## What you might be given

- **An idea in words.** Keep the user's own wording in `brief.md`.
- **A file.** Read it, and keep a copy in the notebook. Convert Word files with `textutil` or `pandoc`.
- **A blueprint.** Any `.json` file with a `nodes` list, or a folder that holds a `blueprint.json`. See below.
- **A GitHub issue.** `gh issue view <n> --json title,body,state,comments,labels,url`. Without `gh`, use whatever GitHub tool is connected, or ask for the text. Check that it belongs to this repository.
- **A link.** Prefer a connected tool for that service, then a plain fetch. If it's behind a login, ask the user to paste it.
- **An error or a log.** Treat it as a bug. See below.
- **Nothing.** List the unfinished notebooks of this repository, and ask what to do.

Follow a link inside a source only when the source makes no sense without it. Tell the user about anything important you couldn't open.

## Blueprints

`blueprint.json` is the data behind a page made by the blueprint plugin. It describes a system: parts, connections, step-by-step flows, decisions, failure cases, and often the files behind each one. It's long and full of layout, so don't read it directly. Run this with Node 18 or later, from inside the repository:

```bash
node <plugin folder>/scripts/blueprint-brief.mjs <blueprint.json or folder> --repo <checkout> > <notebook>/blueprint.md
```

It leaves out the layout, includes the pages of a guide that is split into modules, and starts with a "Standing" section: where the blueprint came from, how many of its files exist here, and which changed since it was made. If the script reports an error, show it to the user. Without Node, read the JSON, ignoring positions, colours and zones.

Record the blueprint's path in `brief.md`, and which of these roles it plays:

| Role | When | What it means |
|---|---|---|
| **Map** | It describes this repository's code | It says how things are. The task still has to come from the user. The mapper starts from it and checks what it uses, above all in files that changed. |
| **Target** | It describes something that isn't built here yet: a design, or the "after" side of a preview (`after.json`) | It says what to build. Flows become done-when statements, decisions are settled, and failure cases are behaviour to build. |
| **Reference** | It describes someone else's system (its evidence is `public-sources`) | It's an example to learn from. Take ideas that suit this project's size. It binds nothing, and its numbers belong to the other system. |

The script suggests a role. Go with it when it fits what the user said, and ask when it doesn't. Things to remember:

- **A map with no task:** ask what they want to change. If it lists caveats, or failures with no recovery, offer the best one or two as ideas.
- **A target:** compare it with the code first, because part of it may exist. If it's too much for one sitting, go to `workon:research`.
- **Items marked "inferred" or "unverified"** are guesses. Confirm them before anything depends on them.
- **Two blueprints of the same system,** such as `current.json` and `after.json`: the difference between them is the task.
- If the user names a blueprint without a path, look in `.blueprint/*/`, `$BLUEPRINT_DIR` and `docs/architecture/*/`.

## Bugs

Before the brief is finished, write down how to trigger the bug, what happens and what should happen. The done-when list of a bug always includes:

- the trigger no longer causes the problem, because its cause is gone and not because the symptom is hidden;
- a test fails on the old code and passes on the new. If that's impossible, say why, and what stands in for it.

Sometimes the code is right and the situation is normal, such as a missing record or a dropped connection. Then the fix is to respond to it properly. Say that in the brief.

Logs can contain people's details and secrets. Replace them with placeholders before you write anything down.

## Naming

Give the task a short name that a person would remember, two to four lowercase words joined by hyphens, with the issue number at the end if it has one: `csv-export`, `login-loop-123`. The notebook, the worktree and the branch all use it.

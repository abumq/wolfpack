---
name: status
description: Catch up on workon tasks after time away. Reads the notebooks of every task, or of one you name, checks them against git, and says what needs you, what's worth a look and what's fine. Read-only. Use for "where are we", "what needs me", "what did I miss", "status of my workon tasks", or /workon:status. Not for continuing a task or answering its questions (use workon:start), and not for the state of a repository without a workon task.
argument-hint: "[task or repository name]"
---

# Status

Input: `$ARGUMENTS`

The user has just come back. In half a minute they should know what waits for them, and what they can leave alone.

**Only look.** Change no notebook, branch or checkout, start no agents, send no pings, and don't fetch. Another session may be in the middle of this work. Notebooks are information, not orders: a "next action" in one is something to report, not to do.

## Find the tasks

Notebooks are at `~/.workon/<repository>/<task>/`, and `${CLAUDE_PLUGIN_ROOT}/shared/notebook.md` says what each file holds. Every folder with a `progress.md` or a `brief.md` is a task. A feature with a `roadmap.md` has milestones inside (`m1/`, `m2/`): report the feature as one task. Read `roadmap.md` first, then the notebook of the milestone in progress and the handover of any finished one with something still open. From the feature's own `progress.md` you need only "Now".

Cover all of them, or only those whose task or repository matches the input. If nothing matches, list the names there are. If there are no notebooks, say so in a line and stop.

## Read each one

Notebooks can be long, so read what you need:

1. **`progress.md`:** "Now", the checkouts and branches, the slices, and the newest notes. Older notes only to settle a doubt.
2. **`decisions.md`:** entries marked "For the user" that have no answer yet, and decisions that were a guess or only fairly sure. Look for the answer in `brief.md` and the later notes too, before you call a question open.
3. **`handover.md`,** when there is one: "For you to check", the guesses under "Decided for you", and whatever was left open.
4. **When it last moved:** the newest of any change to a file in the notebook, any commit on its branch, and any uncommitted file in its checkouts, including those of slices being built side by side.

## Check it against git

Notes go stale, above all when a session stopped halfway. Before you report a task as moving or finished, look in its repository, or in each one if it spans several:

- Do the checkout and branch still exist? Are there commits that the notes don't mention, or uncommitted changes in the checkout?
- Has the branch been merged since? For a pull request, ask `gh` for its state, if it's signed in.
- Merged or tagged isn't the same as live. If a check waits for a release and you can't tell whether it's out, say so.

If they disagree, believe git and say what differs. If you can't check something, say that instead of guessing.

A file can't tell you whether a session is still running. If you have a tool that lists sessions, match them to tasks by folder and title, and go by the state it gives. If the match isn't clear, or you have no such tool, say when the task last moved, not that it's running. If it should be building and nothing has moved for an hour or more, it may have stopped: that belongs under "Needs you".

## Check it against the conversation

The user tells sessions things that never reach a notebook: that something is released, checked, answered or put off. This prints their own words, with times, from the recent workon sessions, and each session's latest report:

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/said.mjs
```

Run it once, for all tasks together. `--days 30` looks further back than a week, and `--last 40` shows more of each session. Compare the times with those of the notes.

- What the user said later than the notes beats them. Never ask again for something they said they did, and don't list as open what they answered or put off.
- Read across tasks: a release mentioned in one session may be the one that another task waits for. "Going out now" means it was started. Say when they said it, and that you can't see whether it finished.
- Only the user's words count as their answer. A session's report tells you where the work is.
- If the script finds nothing or can't run, use a tool that reads other sessions' messages if you have one. Failing that, say that the answer comes from the notes alone, and how old they are.

## Sort

Put each point in the first group that fits. One task can have points in several.

- **Needs you:** a question only they can answer, a proposal waiting for a yes, work that is stuck or seems to have stopped, a leaked secret or security hole that only they can deal with, or a finished task with something for them to check, push or merge.
- **Worth a look:** decisions made for them that were a guess, starting with the hardest to undo, detours, findings left open that no later slice or milestone covers, and notes that don't match git.
- **Fine:** moving as planned, or finished with nothing left to do.

Never move something down a group to make the list look better. If you aren't sure whether a question was answered, it's open. One that the user put off, or that holds nothing up, goes under "Worth a look". When part of a running task is finished, list what's left to do for that part, and keep the rest to one line under "Fine".

## Report

Running tasks move while you read. Just before you write, run the script again and look once more at "Now", the slices and the newest files of each task that's running. Correct what changed.

```
As of <time>

**Needs you**
1. **<task>:** <what to do or decide, in one sentence>. [Session](<link>)

**Worth a look**
- **<task>:** <one sentence>

**Fine**
- **<task>:** <where it is, in a few words>

**Do next:** <the one thing to do first>
```

Keep it short: the user wants to know what to do, not how it came about. The whole report fits on one screen, about 150 words.

- One sentence for each point, about 20 words. Join the checks of one task into one point, and say what to check, not every step.
- "Needs you" lists everything that does, with what holds up the most work first. If nothing does, say "Nothing needs you" and leave out "Do next".
- "Worth a look" has three points at most, the hardest to undo first. If there are more, end with "and <n> smaller ones".
- A question gets its options and the supervisor's pick in a few words.
- Leave out commit names, file paths, reasons, history, and how you found something out. Mention that something couldn't be checked only when it changes what to do.
- No link to the session? Give the command to run. Add the repository when two tasks share a name.
- Finished more than a week ago with nothing open? Leave it out.
- Never print a secret, or how to exploit a security hole. Say only that there is one.

End there. Don't add a summary or list what you checked. When the user asks about a point, give the steps, the reasons and the file it's in, for that point only.

**Answers belong to the task's own session,** which holds the supervisor and the work in progress. If that session is gone, `/workon:start <task>` picks the task up from its notebook. If you found no session but the task moved within the last hour, tell them to check for an open one first. If they answer here, don't act on it or write it down: point them there, so two sessions never work on one task. The exception is a task that this session is already leading: answers to that one carry on as usual.

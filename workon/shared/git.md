# Git

One task, one branch, one commit per slice. The branch is `<task>`, with the prefix the project's other branches use, if they have one.

## Before anything

- Not a repository, or no commits yet? Offer to set that up, and wait for a yes.
- Work out the base: what the user said, else the remote's default branch, else `main` or `master`, else the branch that is checked out. Fetch it when there's a remote, and build on the fetched version. If the local copy has unpushed commits, ask which one to build on. If you can't fetch, carry on and mention it.
- Write the exact commit you start from in `progress.md`. "Start commit" below means this one.

## A checkout to work in

**Continuing:** use the checkout in `progress.md`. If it's gone and the branch remains, make a new one for that branch.

**With `here`:** the current checkout has to be clean. Create the branch in it.

**Otherwise,** make a worktree, so the user can keep using their own checkout. If the session is already in a clean worktree with no other work on it, use that. Otherwise, from the top of the main checkout:

```bash
git worktree add --no-track -b <branch> .claude/worktrees/<task> <start commit>
```

For research, which only reads, use `--detach` in place of `--no-track -b <branch>`.

- First make sure git ignores `.claude/worktrees/`. If it doesn't, add that line to `.git/info/exclude`, which stays on this machine.
- If a sandbox blocks the command, clear away the partial folder. Then ask the user to run the command themselves, or to exempt `git worktree` from the sandbox in their settings.
- Move the session into the worktree with `EnterWorktree` if you have it. If you don't, use full paths.
- A new worktree has no installed packages and no untracked files such as `.env`. The builder installs packages. Ask before you copy an untracked file across, and never show what's in it.

## Committing

Name the files you stage; never stage everything at once. Keep out secrets, build results and personal settings. Match the style of recent messages. The body says why the change exists, which done-when items it serves, and anything left out on purpose.

Amend only the newest slice, and only while it's unpushed. Leave other people's branches and commits alone.

## Leaving it behind

**keep:** note the last commit in `progress.md`, so nothing can get lost, then run `git reset <start commit>`. The work stays as uncommitted changes. Put a suggested message in the handover.

**commit:** nothing to do.

**pr:** push the branch and open one draft pull request.

**stack:** give each slice a branch that points at its commit (`git branch <branch>-<n> <commit>`), and push them. Open a draft for each, based on the one before it; the first is based on the base branch. Say in each one where it sits in the order. They merge from the first to the last.

For pull requests:

- Check that there isn't one for the branch already. If there is, push to it and leave its description as it is.
- Use the project's template. Without one, look at how the user described their last few, and write like that: what changes for people, why, how it was tested, and where to look closely.
- Refer to the issue if there is one. Say it closes the issue only if every done-when item is met.
- Leave out notebook paths and anything private. Say only what was really tested.
- If a push is refused, stop and tell the user. Don't force it.

## Cleaning up

Cleaning up is for the user to do, or to ask for, after the work is merged. Give them the commands:

```bash
git worktree remove .claude/worktrees/<task>
git branch -d <branch>
```

Git refuses `-d` when the pull request was squashed. `-D` is fine once the pull request shows as merged and nothing was added since. A research checkout has nothing to lose, so remove it yourself.

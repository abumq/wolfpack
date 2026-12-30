<p align="center">
  <img src="assets/wolfpack-logo-sm.png" alt="Wolfpack Logo" width="200">
</p>

<h1 align="center">Wolfpack</h1>

<p align="center">
  A plugin marketplace for Claude Code agent skills. The blueprint skills also work in Codex, GitHub Copilot and Cursor.
</p>

| Skill | What it does |
|---|---|
| [blueprint](blueprint) | **`/blueprint:unfold`** — Turn any software system into an interactive guide that reveals its architecture, components, and end-to-end workflows.<br><br>**`/blueprint:preview`** — Shows what a PR, branch or commit would change in the system, with three views: Current, After, and After + marks.<br><br>**`/blueprint:reconstruct`** — Reverse-engineers an existing system into a technical design that a coding agent can rebuild from. Splits the build into ordered chunks with acceptance checks, sizes the system to identify suitable subsystems in large systems, and pushes back when the scope is too large.<br><br>**`/blueprint:research`** — Explains a system whose code you don't have, reconstructed from official docs, engineering blogs, papers and talks. Every claim links to its source and is marked verified, inferred or unknown. |
| [workon](workon) | **`/workon:start`** — Turns an idea, spec, issue, error or blueprint into working code. Agrees with you on what done means, proposes a plan, then builds it in small slices with each one inspected.<br><br>**`/workon:research`** — Compares directions for a big feature, designs the one you pick, and cuts it into milestones that `/workon:start` builds.<br><br>**`/workon:status`** — Catches you up on your tasks: what needs you, what's worth a look, and what's fine.<br><br>Claude Code only. |

## Install

```text
/plugin marketplace add abumq/wolfpack
/plugin install blueprint@wolfpack
/plugin install workon@wolfpack
```

## Update

Run this from the CLI

```text
claude plugin marketplace update wolfpack
claude plugin update blueprint@wolfpack
claude plugin update workon@wolfpack
```

## License

[MIT](LICENSE)

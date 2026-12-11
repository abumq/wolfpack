<p align="center">
  <img src="assets/wolfpack-logo-sm.png" alt="Wolfpack Logo" width="200">
</p>

<h1 align="center">Wolfpack</h1>

<p align="center">
  A plugin marketplace for Claude Code agent skills. The skills also work in Codex, GitHub Copilot and Cursor.
</p>

| Skill | What it does |
|---|---|
| [blueprint](blueprint) | **`/blueprint:unfold`** — Turn any software system into an interactive guide that reveals its architecture, components, and end-to-end workflows.<br><br>**`/blueprint:preview`** — Shows what a PR, branch or commit would change in the system, with three views: Current, After, and After + marks.<br><br>**`/blueprint:reconstruct`** — Reverse-engineers an existing system into a technical design that a coding agent can rebuild from. Splits the build into ordered chunks with acceptance checks, sizes the system to identify suitable subsystems in large systems, and pushes back when the scope is too large.<br><br>**`/blueprint:research`** — Explains a system whose code you don't have, reconstructed from official docs, engineering blogs, papers and talks. Every claim links to its source and is marked verified, inferred or unknown. |

## Install

```text
/plugin marketplace add abumq/wolfpack
/plugin install blueprint@wolfpack
```

## Update

Run this from the CLI

```text
claude plugin marketplace update wolfpack
claude plugin update blueprint@wolfpack
```

## License

[MIT](LICENSE)

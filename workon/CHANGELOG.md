# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [0.4.3] - 2026-12-30

### Changed

- `/workon:status` answers in about 150 words: one sentence for each point, and the one thing to do first. Ask about a point to get its details.

## [0.4.2] - 2026-12-30

### Fixed

- `/workon:status` also reads what you said in the recent workon sessions, so it doesn't ask about things you already said are released, checked or put off. `scripts/said.mjs` finds your messages in Claude Code's transcripts on this machine.
- `/workon:status` looks at running tasks once more just before it answers, and says what time the answer is from.
- `/workon:start` keeps "Now" in `progress.md` up to date with every slice, and notes what you tell it about releases and checks, also after the handover.

## [0.4.1] - 2026-12-30

### Fixed

- `/workon:status` counts uncommitted files when it works out when a task last moved, so a long slice that is still being built isn't reported as stopped.
- `/workon:status` leaves out open findings that a later slice or milestone already covers.
- `/workon:status` tells you to check for an open session before you restart a task that moved within the last hour.

## [0.4.0] - 2026-12-30

### Added

- `/workon:status`: catches you up on all your tasks, or one of them. It reads the notebooks, checks them against git, and sorts what it finds into what needs you, what's worth a look and what's fine. It changes nothing.

## [0.3.1] - 2026-12-30

### Changed

- The examples and hints use `fox ping`, which replaced `fox slack` in fox 1.3.0. If `ping` in your `~/.workon/config.json` is `["fox", "slack"]`, change it to `["fox", "ping"]`.
- The `ask` example uses fox's default Slack destination.

## [0.3.0] - 2026-12-30

### Added

- Low-risk questions can be answered with buttons in Slack, through `fox ask` or another command set as `ask` in `~/.workon/config.json`. `scripts/ask.mjs` sends them.
- The supervisor marks each question *Claude only* or *anywhere*. Security and risky decisions, and the proposal, only send a ping and are answered in the Claude session. `ask.mjs` refuses a question that isn't marked low-risk, or that sounds risky.

## [0.2.0] - 2026-12-30

### Added

- `supervisor` agent: answers the team's questions during `/workon:start`, checks each slice against the goal, records its decisions, and passes on what only the user can decide.
- Pings through a command of your choice, such as `fox slack`, set in `~/.workon/config.json` and sent by `scripts/ping.mjs`.
- Independent slices are built side by side, each in its own worktree. `builders=` sets how many.

## [0.1.0] - 2026-12-30

### Added

- `/workon:start`: from an idea, file, issue, link, error or blueprint to inspected code, with evidence for each "done when" item.
- `/workon:research`: compares directions for a big feature, designs the chosen one and cuts it into milestones that `/workon:start` builds.
- Both read a `blueprint.json` from the blueprint plugin as a map, a target or a reference. `scripts/blueprint-brief.mjs` turns it into Markdown and says which of its files changed since.
- Five agents: `mapper`, `architect`, `critic`, `builder` and `inspector`.

# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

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

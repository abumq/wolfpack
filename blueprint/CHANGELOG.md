# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [0.8.2] - 2026-12-10

### Added

- The animation view zooms and pans like the map: the zoom buttons, the + - 0 keys, Ctrl or Cmd and scroll, and a drag while zoomed in. Full screen and switching views keep the zoom. The build adds a small script to each animation that passes these events, and the page keys, from the sandboxed frame to the page.

## [0.8.1] - 2026-12-10

### Added

- `preview` supports animations. Each view shows the animations of its own model: Current from `current.json`, After and the marked view from `after.json`. The comparison treats an added, removed or changed animation as a difference, and the build reports the count.

## [0.8.0] - 2026-12-10

### Added

- Optional `animations` in the unfold model: a small HTML file that the build puts inside the page. A flow that has one shows an Animation button beside Map and Sequence (key A), in the same diagram area, with the same full screen button. It runs in a sandboxed frame with no network access and follows the page theme. Questions open it with `anim:<id>`.

### Changed

- The npm script `build` is now `build:unfold`, to match `build:preview` and `build:reconstruct`.

## [0.7.2] - 2026-09-10

### Changed

- First public release


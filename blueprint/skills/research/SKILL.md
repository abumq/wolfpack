---
name: research
description: Research how a system or feature is designed from published sources (official docs, engineering blogs, papers, talks) when its code isn't available, and explain it as an interactive blueprint built by blueprint:unfold, with every claim cited and marked verified, inferred or unknown. Use when asked how a product or service you don't have the code of works or is architected, for example "how does Slack deliver messages" or "research Figma's multiplayer design".
argument-hint: "<system, feature or design topic> [--depth summary|full] [--color green|blue|purple|red|pink] [--out <folder>]"
---

# Research a system design

Reconstruct how a system is built from what its owners and credible others have published, then hand that reconstruction to the `unfold` skill, which turns it into its usual interactive guide.

Your job here is the research: find the sources, extract what they establish, cross-check it, and put it together into one coherent account of how the system is built, with each claim marked as verified, inferred or unknown. You write that account as a **research dossier** (Markdown). unfold then does what it always does with a design document: it writes the blueprint (`blueprint.json`), and its scripts validate and render the page. You never write the HTML, and you don't repeat unfold's work here.

Request: `$ARGUMENTS`

## Files

- `references/sources.md`: where to look, the source tiers, dating, cross-checking, and a brief for research sub-agents. Read it before phase 2.
- `references/dossier-format.md`: the dossier format, and how it maps into the blueprint. Read it before phase 3.
- `scripts/check.mjs <research.md> [--no-strict]`: checks the dossier.
- `../unfold/SKILL.md` and `../unfold/references/blueprint-format.md`: how the blueprint is written and built. You follow them in phase 5.
- `../unfold/scripts/outdir.mjs` and `../unfold/scripts/build.mjs`: unfold's own scripts, used as they are.

Run scripts with `node` 18 or later, by absolute path. If `node` is missing, say the skill needs Node 18+ and stop. You need a web search tool and a tool that reads a web page. Without them, say that this skill can't research without web access, and stop: never fall back to what you remember.

## Phase 0: Scope

1. **Subject.** The system, feature or design topic, and the question behind it. "Slack message delivery" could mean the path from send to every open client, push notifications, or storage and search; if it is unclear which, ask. The default is the core path a user would name first (here, from send to every open client), with the rest out of scope.
2. **Code check.** If the user has the code (the current repository is the subject, or they name a path), this is the wrong skill: suggest the `unfold` skill, which reads code, and stop unless they still want published sources only. A component whose code the owner published is fine: its repository is a tier 1 source for that component.
3. **Audience, depth, slug, accent colour** as unfold's phase 0. The page is one page: research sources rarely support more than 16 parts. If the subject needs more, offer two or three narrower subjects instead.
4. **Session title.** `Blueprint research: <summary>`, at most 60 characters. Set it if you have a tool for that.
5. **Folder.** Run `node <skill-dir>/../unfold/scripts/outdir.mjs <slug>`, plus `--dir <folder>` only when the user named one. It prints `dir`, `blueprint`, `page` and `exists`. The dossier goes at `<dir>/research.md`.

Ask at most 3 questions in one message, with defaults. If you can't ask, pick the defaults and list them at the end.

**Refresh.** If `<dir>/research.md` exists, read it, search for sources published after its `Researched` date and for its gaps, update the dossier (new ids continue the numbering), then rebuild. Keep the blueprint's layout positions.

## Phase 1: Plan the research

Write down the questions the page must answer, in this order, for the subject:

1. What are the parts: clients, services, stores, queues, external services?
2. What happens, in order, in the 2 to 4 scenarios that matter most?
3. Where does the important data live, and what states does it go through?
4. Why is it built this way, and what did that cost?
5. What happens when a part fails, and what has failed in public before?
6. What numbers explain its behaviour: scale, latency, limits?

Turn each into 2 or 3 search queries. Start from the owner's own engineering blog and docs (`references/sources.md`, "Where to look").

## Phase 2: Gather sources

Follow `references/sources.md`:

1. Search, then read each promising source in full. Record each one you read as `S<n>` with title, publisher, date, tier and url.
2. From each source, note the facts that answer a question, in your own words, with where in the source they are. Note names (internal system names, store names, protocols) and search for them next.
3. Look for a second source for each part, flow step and decision.
4. Record disagreements as conflicts, with both dates. Record each question that stays unanswered as a gap, with what you searched.

For a broad subject, split the questions across up to 4 parallel sub-agents if your environment has them, each with the brief in `references/sources.md`. Merge their facts yourself.

Never use system design interview material, AI answers or your own memory as a source. Memory is for choosing search terms.

## Phase 3: Synthesise the dossier

Read `references/dossier-format.md`, then write `<dir>/research.md`:

1. **Settle the era.** Pick the newest design the sources support, and say so in the `Era` line. Older facts become conflicts or "as of <year>" claims.
2. **Claims.** Turn the facts into claims in `Components`, `Data`, `Decisions`, `Failures` and `Numbers`, each `[V]` with its sources or `[I]` with what it follows from and why.
3. **Flows.** Put the claims in order as 2 to 4 flows. This is where the reconstruction happens: check that each step connects parts that the claims say talk to each other. Where a step is needed to connect two verified steps but no source states it, add it as an `[I]` claim with the reasoning, or leave the hole and add a gap. Never fill it with a plausible component.
4. **Conflicts and gaps.** List them. A short dossier with honest gaps beats a complete-looking one.

Then check it:

```bash
node <skill-dir>/scripts/check.mjs <dir>/research.md --no-strict
```

Fix every error. A warning about a `[V]` claim on one secondary source means: find a primary source or a second publisher, or mark it `[I]`. Read the hints.

Last, reread the dossier as a sceptic. For each `[V]` claim, would the cited source, read by someone else, say the same thing? Downgrade what it wouldn't.

## Phase 4: Show the findings (interactive only)

Before building, show the user in a few lines: the era, the parts and flows found, how many claims are verified and inferred, the main gaps, and the number of primary sources. If there are fewer than 3 primary sources, say the public record is thin. Ask "Build the blueprint?" with "Yes" first and "Research more on…" second. If you can't ask, build.

## Phase 5: Build with unfold

Read `../unfold/SKILL.md` and follow it with the dossier as the design document, with these changes:

- **Phase 0**: done. Use the subject, slug, audience, depth, accent and folder from here. Don't run `size.mjs`: there is no code.
- **Phase 1**: read the dossier. Its first line tells unfold that there is no code to verify.
- **Phase 2**: skip it. The dossier's claims are the facts.
- **Phase 3**: write the blueprint as `../unfold/references/blueprint-format.md` says under `generated.evidence`, and as `references/dossier-format.md` says under "Into the blueprint". In short: `generated.evidence: "public-sources"` and no `generated.commit` or `generated.branch` (a commit id means nothing for a blueprint built from published sources, even when you run in a repository; the build rejects one), source links instead of files, `"inferred": true` for each `[I]` claim, and a caveat for each gap, conflict and the era. Every part, edge, decision and failure comes from the dossier. If the map or a flow needs something the dossier doesn't have, go back to phase 2 or 3; don't add it in the blueprint.
- **Phases 4 and 5**: as unfold says. Questions a newcomer would ask that the sources don't answer get a `show` target and an answer that says the sources don't say.
- **Phase 6**: as unfold says, and also link the dossier: `[research.md](<absolute path>)`. In a run where you can't ask, don't open or publish the page: give the paths.

Before you deliver, trace the blueprint back: for each decision, failure, number and node, find the claim it comes from. A detail you can't find in the dossier came from somewhere else: add it to the dossier as a claim with its source, or take it out of the blueprint.

## Phase 6: Report

In the final message, after unfold's delivery:

1. The counts: sources (primary), verified and inferred claims, gaps, conflicts.
2. The 2 or 3 gaps that matter most, in one line each.
3. One line: the page shows what the public record supports as of the research date, not the system's internal design.

## Rules

- **No claim without a source.** Every part, connection, step, number, reason and failure on the page comes from a source read in this run, or is marked inferred with its reasoning. What neither covers is a gap, not a guess.
- **Don't imply inside knowledge.** Name internal systems only as the sources name them. Write "the sources describe" or "as of <year>", not "the system does", where the sources are old or partial.
- **Primary first.** A tier 3 source never verifies a claim. Interview-prep designs are not evidence of the real system.
- **Keep the hedges.** If a source says "most", "roughly" or "in some regions", so does the claim.
- **Paraphrase.** Put sources in your own words. Quote at most a few words, and only when the exact wording matters.
- **No secrets, no personal data**, as unfold says. Don't use leaked or confidential material.
- **Reuse unfold.** Don't write HTML, change unfold's renderer, or copy its instructions here. A change to how blueprints are written belongs in unfold.

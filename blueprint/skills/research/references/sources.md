# Finding and weighing sources

Where to look for how a system is built when its code is not available, how much each kind of source can carry, and how to cross-check.

## Tiers

| Tier | What | Can verify a claim |
|---|---|---|
| **1: primary** | Published by the system's owner or by its engineers: official docs and API references, the engineering blog, papers, conference talks and their slides, official postmortems and status-page incident reports, the owner's open-source code of a component, patents filed by the owner. | Yes, alone. |
| **2: credible secondary** | Independent but informed: interviews with the system's engineers in technical press, conference write-ups that quote the talk, analyses that cite tier 1 sources for what they say, books by people who built it. | Only with a second tier 2 source from another publisher, or a tier 1 source. |
| **3: community** | Forums, Q&A sites, social posts, comments, and articles that cite nothing. | Never. It can point to a tier 1 source, or support an `[I]`. |

Judge the page, not the site: a tier 1 blog post that says "roughly" is weaker on that point than its exact neighbour.

**Not evidence of the real design, whatever the tier:**

- "System design interview" articles, courses and videos ("How to design Slack"). They describe a design someone could build, not the one that was built. They often look authoritative and cite nothing.
- Answers from an AI, including your own memory. Use what you remember to choose search terms, never as a source.
- Job postings: they name technologies a company uses somewhere, not where or how.
- Leaked, confidential or paywalled-and-copied material. Don't use it.

## Where to look

1. **The owner's own pages**: engineering blog (search `site:<their domain> engineering <topic>`), docs and API reference (limits, delivery guarantees, ordering and retry semantics often appear here first), status page and incident history, research publications.
2. **Their engineers' talks**: QCon, Strange Loop, USENIX, re:Invent, KubeCon, @Scale and similar. Slides and transcripts are tier 1.
3. **Open-source components** they published: the repo's README and design notes are tier 1 for that component only.
4. **Interviews and write-ups**: InfoQ and similar technical press, podcasts with transcripts.
5. **Papers** that describe their system, often with a name you can then search.

Search for the names you find. A blog post that says "our job queue, Kale" gives you `Kale` to search next. Read each source in full, not its search snippet: the snippet drops the qualifier.

## Dating and eras

Designs change. Record each source's date. Before merging two sources into one design, check that they describe the same era. When they don't, the dossier describes the newest era the sources support, says so in its `Era` line, and lists the older facts as conflicts or with "as of <year>". Never stitch a 2016 component to a 2024 flow without saying so.

## Cross-checking

- A second source counts only when it is independent. A news piece that retells an engineering blog post adds nothing: cite the post. It counts when it adds its own reporting, such as an interview.
- Each part on the map, each flow step and each decision: look for a second source. Two primary sources agreeing is best; a primary and a secondary is fine. One primary source is enough to verify, but say "single source" in the claim when the point is surprising or load-bearing.
- Numbers: give the date and the exact wording ("over 1 billion messages a day", not "1B/day"). A number from 2018 is a 2018 number.
- When sources disagree, record a conflict. Don't average them, and don't silently pick one.
- When a source hedges ("we're moving to", "in some regions"), keep the hedge in the claim.

## When to stop

Stop searching for a question when you have a tier 1 answer and a cross-check, or after about 4 targeted searches that turn up nothing new. Then it is a gap, with what you searched. A typical dossier has 6 to 20 sources. Fewer than 3 tier 1 sources usually means the public record is thin: say so plainly in the final message rather than padding with tier 3 sources.

## Brief for a research sub-agent

When you split the research, give each sub-agent: the subject and the era, its research questions, this file, and this brief:

> Find published sources that answer these questions about <subject>. For each source you read in full, return: url, title, publisher, date, tier (per sources.md), and each fact it states that answers a question, in your own words, with the section it is in. Mark a fact you inferred rather than read as inferred, with your reasoning. Return the questions you could not answer, with what you searched. Don't use system design interview material, AI answers or memory as sources. Don't write the dossier; return facts only.

Merge their facts yourself, renumbering the sources, and drop duplicates.

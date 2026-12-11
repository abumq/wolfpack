# Full depth

Read this only when the depth is `full`. It replaces phase 1 and the sizes in phase 3, and adds a coverage check to phase 5. Everything else in `SKILL.md` still applies.

The goal: every component, table, setting, flow, external dependency, number and decision the design document names has a home on the page, or is listed in `caveats` as left out on purpose. The main session never reads the whole document: sub-agents read it and return facts.

## 1. Extract the document to plain text

Put the work files in a scratch folder (your scratchpad, or a temporary folder), not in the output folder.

- Local file or public URL: convert it to Markdown with a converter that is installed, for example `pandoc -t gfm <file> -o doc.md` (HTML, docx) or `curl -sL <url> | pandoc -f html -t gfm -o doc.md`. A Markdown file is already text.
- No converter, or only a tool can read it (an artifact link, a connector): have one sub-agent read it in parts (with the tool's offset and limit) and write it to `doc.md` as plain text with `#` headings. It replies with the file's size only.

Then list the headings with their line numbers and sizes, without reading the body:

```bash
awk '/^#{1,4} /{if(h)printf "%6d %7d  %s\n",s,b,h; h=$0; s=NR; b=0} {b+=length($0)+1} END{printf "%6d %7d  %s\n",s,b,h}' doc.md > headings.txt
```

## 2. Read it with sub-agents

Split the headings into groups of whole sections, about 80 KB each, keeping a section with its subsections. Give each group to one sub-agent (a read-only search agent where available), at most 6 at a time; send more in waves. Brief each one:

> Read lines <from>-<to> of <scratch>/doc.md, sections <names>. Don't read outside them.
> Report each fact on one line as `<kind> | <claim> | §<section>`. Kinds: component, table (its key columns and the tables it depends on), setting, flow (the steps in order), dependency, number (the value and what it limits or costs), decision (its id if the document numbers it, title, why, alternatives, cost, and any ids it says it replaces or folds in), failure, status (a status column and its values), access, open.
> Every name and number counts, even in a table, an appendix or a footnote: report infra and supporting parts (rate limiters, IAM and infrastructure code, existing services or scans it reuses, settings and audit stores) as components.
> Then list every named item in your sections on one line each as `item | <name>`: each component, table, setting, flow, dependency, number and decision id.
> Report what the text says, not what you expect. Don't report secrets. Max 150 lines.

Save the replies to `facts.txt` and the `item` lines, without duplicates, to `covers.txt`. Read only these two files, not the document. To check one claim, read only the lines of its section.

## 3. Check against the code

Run phase 2 in verify mode with the facts as the claims, split by area as `SKILL.md` describes: each sub-agent gets the facts of its area and confirms each one with a `file:line`, or reports it missing or different. The code wins: put each disagreement in `caveats`. A part the code doesn't have yet is `"inferred": true`.

## 4. Write the blueprint at full depth

The sizes in phase 3 don't apply. Instead:

- **Nodes:** one per component the document names, infra and supporting parts included. Small helpers still merge into the node that owns them, and the merge is named in that node's `detail.points`. Use zones and more columns rather than leaving parts out.
- **Tables:** every table the document names, including the ones other tables depend on, with the columns that link them.
- **Flows:** one per scenario the document describes, admin and settings flows included, up to 9 (only 9 get number keys). Fold a short scenario into a step of a related flow rather than dropping it.
- **Decisions:** when the document numbers its decisions, each numbered decision gets its own entry with `ref`, or is folded into a related entry by listing its id in that entry's `ref`. A node lists the ids of the decisions that shaped it in `detail.decisions`, for example `["D17", "D40"]`, and they show as links.
- **Numbers:** every throughput, cost, concurrency, limit, quota and size the document gives, each with its source.
- **Failures and questions:** no upper limit. Keep `questions` to the 8 a newcomer asks first.

Cite the document as `source` with its section, for example `UR-4598 §6.2`, when the code can't confirm a fact.

## 5. Coverage check

Do this at the end of phase 5. Set the blueprint's `covers` to the items in `covers.txt`, and add every decision id. Build again: the checker warns with the list of items the blueprint doesn't mention. For each one, add it to the blueprint where it belongs, or add a caveat `Left out: <item>, because <reason>`. It is done when there is no `covers` warning.

The hints still apply. An edge that no flow uses goes into a step of a flow when the document describes it; otherwise leave the hint. Don't add a flow or a decision only to silence a hint.

## 6. In the final message

Say that the depth was full, and give the counts: numbered decisions with their own entry and folded, `covers` items, and items left out in `caveats`.

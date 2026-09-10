# Fidelity check: could an agent build it from this?

Reading your own design, you fill gaps with what you remember of the code. A reader with only the design can't. This check puts that reader to work.

## 1. Write the questions

Write 12 to 20 questions whose answers a builder needs and the code holds. Spread them over:

- the data model (a key, a constraint, a default, a status value);
- an interface (a status code, an error code, a field, paging);
- a rule (an order of operations, a dedupe key, a calculation);
- concurrency (what stops two workers doing the same work);
- a failure (what happens when a dependency times out, or a message is delivered twice);
- a number (a limit, a timeout, a schedule);
- the platform (which call does auth, what a shared client returns);
- one per chunk: "how do I know chunk NN is done?"

Write the answer to each from the code, with its `file:line`. Keep that answer key to yourself.

## 2. Ask a blind reader

Run one sub-agent with **only** the design folder: `design.md` and `chunks/`. Tell it not to read anything else:

> Read only the files in <design dir>. Don't open any other file, and don't search the repository.
> Answer each question from the design alone. For each, give the answer and the heading you found it under,
> or "not in the design". Don't guess.
> <questions>

Without a sub-agent tool, skip this step and say so in the final message; don't answer the questions yourself as the blind reader.

## 3. Grade and fix

| Result | Fix |
|---|---|
| Right, and found where a builder would look | Nothing. |
| Right, but found in an odd place | Move or repeat the fact where the builder needs it (usually the chunk). |
| "Not in the design" | Add the fact. If the code doesn't say either, add it as `[unknown]` and an open question. |
| Wrong | The design is ambiguous or wrong. Rewrite that part. This is the most important result. |

Fix, rebuild, and report the score in the final message: `Fidelity check: 17 of 20 answered right from the design alone; 3 fixed.` Run the check again only if more than a quarter were wrong.

# Extraction: what to take from the code

`unfold` collects enough to explain a system. A reconstruction needs enough to **build** it, so it goes one level deeper: exact shapes, exact rules, exact numbers. Use `../unfold/references/discovery.md` for where to look by stack; this file says what to take from each place.

## By area

| Area | Take | From |
|---|---|---|
| Deployables | Each binary, service, worker, cron job and UI app: how it starts, its args, replicas, schedule, resources, health checks. | `cmd/`, `main.*`, Dockerfiles, Helm and k8s manifests, Procfiles, CI deploy steps. |
| Data model | Every table the subject owns: columns with type, null, default; keys, indexes, unique and check constraints, foreign keys and their `ON DELETE`; enums; triggers. The final shape, not the history: read the migrations in order, or the schema dump if there is one. Tables it reads but doesn't own go under Platform contracts. | Migrations, `schema.*`, ORM models, `CREATE TABLE`. |
| Data access | Each query that matters: what it selects, its filters, its order and paging, its locking (`FOR UPDATE`, `SKIP LOCKED`), its transaction boundary, its upsert rule (`ON CONFLICT`). | Datasource, repository and DAO files. |
| Interfaces | Each endpoint: method, path, auth and permission, params and body fields with types and validation rules, response fields, status codes and error codes, paging, idempotency keys. Each event: topic, payload schema, publisher, consumers, ack and retry settings, ordering keys, dead-letter queue. | Routers, handlers, OpenAPI and proto files, publisher and consumer code. |
| Rules | The business rules in the order the code applies them: validation, state transitions, calculations, dedupe keys, merge rules, sorting rules, rounding, time zones. | Service and domain code. Tests name the rules best. |
| Concurrency | Workers and their count, leases and locks, what is serialised and how, idempotency, what happens on a duplicate delivery. | Worker setup, lock tables, Redis keys, `sync` primitives. |
| Platform contracts | Every import from outside the subject's folders: shared packages, middleware, clients, framework hooks. For each: the functions the subject calls and what it relies on them to do. | The import lists of the subject's files. |
| Configuration | Every env var, flag and config key: name, type, default, where it is read. Names only. | Config structs, `os.Getenv`, settings files, Helm values. |
| Numbers | Limits, sizes, timeouts, retries, backoff, TTLs, schedules, page sizes, batch sizes, rate limits. | Constants and config defaults. |
| Failure handling | Retries, fallbacks, timeouts, dead-letter queues, compensations, and the gaps (a call with no timeout, a multi-step write with no transaction). | Error branches, middleware, client setup. |
| Access | Roles, permissions, tenant scoping (every query filters by tenant?), audit events, encryption, data that must not leave. | Auth middleware, permission checks, audit calls. |
| Behaviour spec | What the tests assert. Each test name is a candidate acceptance check. Note the test helpers and fixtures a rebuild needs. | Unit, integration and end-to-end tests. |
| Why | Reasons, alternatives, costs. | ADRs and design docs, READMEs, comments with "because" or "so that", `git log` messages of the files that matter, and PR descriptions (`gh pr view <n>`, `gh pr list --search <file>`) when `gh` is available. |
| Quirks | Behaviour that looks accidental: a TODO or FIXME on live code, a swallowed error, an inconsistent rule between two paths, dead code still wired in, a test that asserts odd behaviour. | Comments, error handling, duplicated logic. |

## Reading history for the why

The code shows what; history often shows why. For the 10 to 20 files that hold the core rules:

```bash
git log --format='%h %ad %s' --date=short -n 20 -- <file>
git log -S '<constant or function name>' --format='%h %s' -- <paths>   # when a value or rule appeared
gh pr list --state merged --search '<file or feature>' --limit 10     # if gh is set up
```

A reason found only in history is `evidenced` with the commit or PR as its reference. Keep history reading short: it is for decisions, not for a changelog.

## Sub-agent brief

For a subject with more than one area, or a huge system with several selected subsystems, split extraction across parallel sub-agents (read-only search agents where available), one per subsystem or area. Give each this brief:

> Subject: <subject>. Area: <subsystem or area>, paths: <paths>.
> You are collecting facts so that another engineer can rebuild this area with no access to the code.
> Report, each as `fact | file:line`:
> 1. Deployables and how they start.
> 2. Every table owned here: columns with types, null, defaults, keys, indexes, constraints.
> 3. Every endpoint, event and job: shape, auth, status and error codes, retries.
> 4. Business rules in the order applied; dedupe keys; state transitions.
> 5. Concurrency: workers, leases, locks, idempotency.
> 6. Everything imported from outside these paths, and what it is used for.
> 7. Config keys and numbers (limits, timeouts, retries, sizes, schedules).
> 8. Failure handling, and the gaps.
> 9. Tests: the behaviour they assert, one line each.
> 10. Reasons given in comments, docs or commit messages.
> 11. Anything that looks like a bug or an accident.
> Report "not found" rather than guessing. Never report secret values or personal data. Max 200 lines.

Merge their facts yourself. Where two agents disagree, read the code.

## Size discipline

The design is not a copy of the code. Leave out what a competent engineer would write the same way without being told: boilerplate, logging calls, the shape of a generic CRUD handler. Spend the words on what they would get wrong: the rules, the orderings, the keys, the limits, the failure handling and the quirks.

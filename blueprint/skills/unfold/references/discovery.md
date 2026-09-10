# Discovery: where to look

Start from the subject, not from the repository root. Search for the subject's nouns (the feature name, its tables, its routes) and work outwards. Stop when the next file adds nothing to the diagram.

## 1. Deployables and entry points

| Look for | Tells you |
|---|---|
| `cmd/*/main.go`, `src/main.*`, `Program.cs`, `manage.py`, `bin/*` | Processes that run. |
| `package.json` scripts, `Procfile`, `Makefile` targets | How each process starts. |
| `Dockerfile` `CMD`/`ENTRYPOINT`, `docker-compose*.yml` | Services and their dependencies. |
| Kubernetes and Helm (`Deployment`, `CronJob`, `StatefulSet`, `values*.yaml`) | Replicas, schedules, resources, env vars. |
| `serverless.yml`, SAM, CDK, Terraform or OpenTofu (`*.tf`, `*.tofu`), Pulumi | Functions, queues, buckets, triggers, IAM. |
| CI and scheduler configs (`.github/workflows`, cron files, Airflow DAGs) | Scheduled and batch work. |

## 2. Async work

- Queue and topic names: search for `publish`, `subscribe`, `topic`, `queue`, `consumer`, `SendMessage`, `@KafkaListener`, `Celery`, `Sidekiq`, `BullMQ`.
- Concurrency and delivery: max in-flight messages, prefetch, worker count, ack deadlines, retries, dead-letter queues.
- Schedules: cron expressions, `@Scheduled`, `setInterval`, scheduler loops.
- Idempotency and leases: lock tables, `SELECT … FOR UPDATE SKIP LOCKED`, distributed locks.

## 3. Data

- Schema: migrations (`migrations/`, `db/migrate/`, `alembic/`, `*.sql`), `schema.prisma`, ORM models, `CREATE TABLE`.
- Which code reads and writes each table: search for the table name in queries.
- Retention: deletes by age, TTLs, partition drops, archive jobs.
- Sensitive columns: personal data, encrypted fields, tokens. Mark them with a table `tag`; never copy values.
- Caches and search indexes: Redis keys, cache TTLs, index names.

## 4. Edges to the outside

- HTTP clients and SDKs: base URLs, client constructors, retry and rate-limit settings.
- Webhooks, both in and out.
- Identity: OAuth providers, SSO, API keys.

## 5. API and UI

- Route tables: `router.*`, controllers, `@GetMapping`, `app.get(`, OpenAPI specs.
- Auth: middleware, permission checks, roles, feature flags. These feed `access` and `badges`.
- Frontend routes and the API calls each page makes, for the flows a user starts.

## 6. Numbers worth showing

Replicas, concurrency, batch sizes, page sizes, schedules, timeouts, retries and backoff, rate limits, quotas, TTLs, retention periods, size limits. Each needs a `file:line`.

## 7. Why and what if

- **Decisions:** decision records (`docs/adr`, `docs/decisions`, `*.adr.md`), design documents, README sections named "Why" or "Alternatives", and comments that give a reason ("because", "so that", "we can't", "instead of"). A reason in a PR description counts if you can link it.
- **Failure handling:** retry and backoff settings, dead-letter queues, timeouts, circuit breakers, fallbacks, idempotency checks, `ON CONFLICT`, transactions around multi-step writes, and alert or monitor definitions.
- **Gaps:** a call with no timeout, a consumer with no dead-letter queue, or a multi-step write with no transaction is a failure mode too. Say so, with the file and line.
- **Lifecycles:** status and state columns, enums (`CREATE TYPE … AS ENUM`, `enum Status`), state machines, and every `UPDATE … SET status`.

## Stack hints

- **Go:** `cmd/` holds binaries; look for `wire.go` and provider sets for dependencies; `context` deadlines for timeouts.
- **Node and TypeScript:** `package.json` workspaces, `src/index.ts`, NestJS modules, Next.js `app/` or `pages/api/`.
- **Python:** Django `urls.py` and `models.py`, FastAPI routers, Celery `tasks.py`, Airflow `dags/`.
- **Java and Kotlin:** Spring `@RestController`, `@Scheduled`, `application.yml`, Flyway or Liquibase migrations.
- **Ruby:** Rails `config/routes.rb`, `app/jobs`, `db/schema.rb`, Sidekiq config.
- **.NET:** `Program.cs`, controllers, `IHostedService`, EF Core migrations.

## Sub-agent brief template

When you split discovery across sub-agents, give each one this brief:

> Subject: <subject>. Area: <deploy config | data layer | async processing | API and UI>.
> Find the components, tables, connections and numbers in this area that belong to the subject.
> Also report the reasons the code or its docs give for a design choice, how each part handles a failure
> (retries, timeouts, dead-letter queues, fallbacks, or none), and the status columns and their values.
> Report each fact on one line as `claim | file:line`. Report "not found" rather than guessing.
> Don't report secrets or values of credentials. Max 60 lines.

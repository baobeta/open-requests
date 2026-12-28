# Phase 6: The tool can be run by somebody else

**Goal:** a person who did not write this tool can start it with one command, see whether it is healthy, stop it safely and get the data back after a loss, without ever seeing email text in a log.

**In one paragraph:** the server and the worker each get a container image. Settings are checked once at the start, and the program refuses to start when one is wrong. Logs are structured and hold only ids and kinds. A health route tells whether the database answers and whether checks are running. Stopping finishes within seconds. One command makes a backup and another proves that it can be read back. A compose file runs everything behind HTTPS.

**Not in this phase:** a real deployment to a cloud, a real domain or certificate, Google's verification of the app, a secret store of a cloud provider, monitoring services. The README says how each would be added.

## What was read and tried

| Fact | Source |
| --- | --- |
| Vite+ publishes a toolchain image `ghcr.io/voidzero-dev/vite-plus` for builds. It is not meant as a runtime image. The guide shows a build in three stages: build, production dependencies, and a slim runtime with only Node.js and the app, run as a user without rights. | Vite+ guide "Docker", saved on 28 December |
| The guide's example is for one package. For this workspace, the files to copy and the build command must be worked out and tried. | Not in the guide |
| The server starts with `logger: false` today. Fastify has a built-in structured logger (pino). | `apps/server/src/pageServer.ts` |
| There is no health route and no limit on requests per address today. | Searched the code |
| Docker 28 is installed on this computer. | `docker --version` |

Everything else about `@fastify/rate-limit`, `@fastify/helmet`, pino's redaction, `pg_dump` and Caddy must be read in their own documentation before it is used, and the plan's table gets a line for each.

## Decisions

| Question | Decision | Why |
| --- | --- | --- |
| How many images? | Two: `server` (with the built page) and `worker`. One Dockerfile with two targets. | The plan of the monorepo says one image per app. They share every layer but the last. |
| Which database in containers? | Postgres only. The folder database stays for a single computer. | The folder database can be opened by one program, and the worker is a second one. |
| Who runs the migrations? | A separate command `vp run migrate`, run once before the programs start. The server and the worker refuse to start on a database that is behind. | Two programs that migrate at the same moment is a known way to break a database. |
| Settings | One pure function per program reads all settings with zod and returns either the settings or a list of every problem, in words, without the values. | The outline asks for it. A secret must never appear in an error. |
| Logs | Fastify's logger, JSON lines, one line per request with method, route pattern, status, duration and a request id. Never the query string, body, headers, cookies, addresses or subjects. A test sends a request full of marked secrets and searches the log for them. | "Structured logs without email text, names or tokens" needs a proof, not a promise. |
| Health | `GET /healthz` answers 200 when the process runs. `GET /readyz` answers 200 only when the database answers and migrations are current, and says how old the oldest due check is. Neither needs a session, and neither shows a count of people. | An orchestrator needs both. An open route must not leak who uses the tool. |
| Stopping | On SIGTERM the server stops taking requests, the loop stops within seconds (built in Phase 5), the pool closes, the process ends with 0. A second signal ends it at once. | A container gets 10 seconds by default. |
| Limits per address | `@fastify/rate-limit` on the sign-in routes and on changes, with named limits. Behind a proxy the address comes from a setting `TRUSTED_PROXY`, off by default. | Phase 4's review named sign-in attempts that can be filled. A wrong proxy setting lets anybody fake their address. |
| Security headers | A strict Content-Security-Policy and the usual headers, set once. Checked in the browser, because Reka UI and Tailwind must keep working. | The page shows email text. |
| HTTPS | Caddy in the compose file, with its own local certificate for `https://localhost`. `PUBLIC_ADDRESS` is that address. | The session cookie is `Secure`, and the http risk named in Phase 4 goes away. No real domain is needed to try it. |
| Secrets | From the environment or from files (`TOKEN_KEY_FILE` beside `TOKEN_KEY`), so Docker secrets work. Nothing secret in an image layer; a test of the image searches for marked values. | The token key must be apart from the data. |
| Backups | `vp run backup` writes a compressed dump with `pg_dump` into a folder outside the repository. `vp run backup-check` restores the newest dump into a temporary Postgres and compares row counts per table. The README says that a backup holds email text and deleted emails until it is removed. | A backup that was never restored is a hope. |
| Old data | A setting `KEEP_EMAILS_DAYS` (default 90). The worker removes threads whose last email is older, with their results. Marks stay. | Open since Phase 3: "Old emails are never deleted." |
| Error reports | No outside service. Errors go to the log as a kind and a request id. | Sending errors outside is a decision of the firm. |

## Tasks

Each task starts with a failing test. `vp run verify` before every commit.

1. **Settings for the worker and the new settings** (core, pure), with every problem reported at once and no value in the text.
2. **`vp run migrate`, and the refusal to start on an old database** (store, server, worker).
3. **Logs** with the marked-secrets test, for the server and the worker.
4. **`/healthz` and `/readyz`.**
5. **Stopping** of server and worker, with a test that measures the time.
6. **Limits per address and security headers,** checked in the browser.
7. **Old emails are removed** (core rule, store, worker).
8. **The Dockerfile and `.dockerignore`.** A script test builds both images, searches their layers for marked secrets and for `.env`, and checks that they run as a user without rights.
9. **The compose file** with Postgres, migrate, server, worker and Caddy. `vp run trial-up` starts it with the invented Google and invented secrets made on the spot. Looked at in the browser on `https://localhost`.
10. **Backup and backup-check.**
11. **README: "Run it for a team"**, the checklist "Before real email is used" updated, and a page `docs/operations.md` with what to do when: the database is full, the key leaked, Google refuses, a backup must be restored.
12. **Reviews:** security review of the whole phase, code review with deliberate changes, my own look in the browser, results in this plan.

## Risks

| Risk | Answer |
| --- | --- |
| The image holds a secret or the `.env` file | `.dockerignore`, and the test of Task 8. |
| The Content-Security-Policy breaks the page silently | Looked at in the browser at three widths, and the console must be empty. |
| A limit per address locks out a whole office behind one address | Generous named limits, and the README says how to change them. |
| The folder database and containers get mixed up | The container programs refuse to start without `DATABASE_URL`. |
| Removing old emails removes something a person still needs | Marks stay, the default is 90 days, and the page's origin text says how long emails are kept. |

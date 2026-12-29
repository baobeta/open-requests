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
| `@fastify/rate-limit` 11.3.1 can work without a limit on every route: with `global: false`, `createRateLimit` gives a function that only answers whether an address is over its limit. It then sets no headers and sends no answer, so the program does both. | Its README and its code |
| It counts by `request.ip`. IPv6 addresses are counted together by network, /64 when nothing is set. | Its README and its code |
| It keeps the counts in the memory of the process, at most 5,000 addresses for each limit. A restart starts at zero. Each `createRateLimit` has its own counts. | Its code |
| Fastify reads the address of a visitor from `X-Forwarded-For` only with `trustProxy`. It takes addresses, networks and names such as `loopback`. The value `true` believes everybody. | Fastify documentation, "Server" |
| `@fastify/helmet` 13 sets the headers of helmet 8 with a policy that is wider than ours, for example `style-src` with `unsafe-inline`. It works inside Fastify, so an answer to a broken request does not get its headers. | Its README and the README of helmet |
| The lines that Fastify writes by itself hold the whole address with the query string, and raw errors. A `LogController` can replace them. | Fastify documentation, "Logging", and its code |
| pino can look at every entry before it is written, with `hooks.logMethod`. With `sync: true` a line is written before the process ends. | pino documentation, "API", and tried |
| The migrator of Drizzle takes no lock. It compares the time of the last saved migration with its files and runs all missing files in one transaction. | Its code |
| `server.close()` of Node.js ends unused connections only once. A connection that a browser keeps open afterwards, or one that was never used, holds the server open. | Tried: stopping waited for the whole time until this was handled |
| Control and C under `vp run` reaches the program as one signal, not as two. | Tried in a terminal |
| Google writes free text into the field `error` of an answer. | The test with marked secrets found it in our log |
| Caddy's `reverse_proxy` passes the headers of a request on unchanged, also `Host`. It sets `X-Forwarded-For`, `-Proto` and `-Host` itself and ignores what a visitor writes there, unless `trusted_proxies` is set. | Caddy documentation, "reverse_proxy", and tried |
| For `localhost` and names such as `*.localhost` and `*.internal`, Caddy makes a certificate with its own authority and keeps it in `/data`. `skip_install_trust` stops it from adding this authority to the computer. | Caddy documentation, "Automatic HTTPS" and "Global options" |
| For other names it asks a public authority. With the TLS-ALPN challenge, port 443 alone is enough, but it must be reachable from the internet. | Caddy documentation, "Automatic HTTPS" |
| Without `grace_period`, Caddy waits for open connections without an end when it stops. `admin off` also turns off changing the settings while it runs. `{$NAME}` is replaced before the file is read. | Caddy documentation, "Global options" and "Caddyfile concepts" |
| When the page is down, Caddy writes the whole address, with the sign-in code, and the headers into its error log. The log format `filter` can delete them. | Tried, and Caddy documentation, "log" |
| Caddy in a container without rights cannot start without `NET_BIND_SERVICE`, also for a high port. | Tried |
| A variable in the terminal wins over `--env-file` of Docker Compose. So the trial starts Docker with only the variables that Docker needs. | Docker documentation, "Environment variables precedence", and tried |
| `docker compose up --wait` accepts services that end with 0. It also reports success while a program starts again and again because of a wrong setting. | Tried with Compose 2.35.1 |
| Browsers and macOS lead every name below `localhost` to the own computer. | Tried with Chrome and curl |
| Google accepts only redirect addresses whose ending is on the public suffix list, or `localhost`. | Google documentation, "Using OAuth 2.0 for Web Server Applications" |
| `pg_dump` is consistent while others write. `--snapshot` uses the snapshot of another session, so the numbers of rows can be of the same moment. The format `custom` is compressed. Roles are not in the dump. | Postgres 17 documentation, "pg_dump", and tried |
| `pg_restore` goes on after a problem unless `--exit-on-error` is set. | Postgres 17 documentation, "pg_restore" |
| When the disk is full, Postgres refuses new connections with the code 53100, while `pg_isready` still calls it ready. It goes on by itself when there is room again. | Tried with a disk of 120 MB |
| A test process with an in-process database needs 1.4 GB of memory. One start takes 0.5 seconds alone, about 2 with 5 processes, 4 to 5 with 10, and up to 30 with 20. | Measured on this computer with 16 GB |

## Decisions

| Question | Decision | Why |
| --- | --- | --- |
| How many images? | Two: `server` (with the built page) and `worker`. One Dockerfile with two targets. | The plan of the monorepo says one image per app. They share every layer but the last. |
| Which database in containers? | Postgres only. The folder database stays for a single computer. | The folder database can be opened by one program, and the worker is a second one. |
| Who runs the migrations? | A separate command `vp run migrate`, run once before the programs start. The server and the worker refuse to start on a database that is behind. | Two programs that migrate at the same moment is a known way to break a database. |
| Settings | One pure function per program reads all settings, most of them with zod, and returns either the settings or a list of every problem, in words, without the values. | The outline asks for it. A secret must never appear in an error. `FINDER`, the two limits for the AI and `DATABASE_URL` are read by own rules, because they depend on each other or on the way the program is started. |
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

## Results of the first half (29 December 2026)

Tasks 1 to 7 are built. Everything was tested with the invented Google and the free finder. No real Google call and no paid run was made. The README explains the new settings, commands and routes.

| Task | What there is now |
| --- | --- |
| 1. Settings | One pure function for the page and one for the worker. Both name every problem at once, without a value. New: `TOKEN_KEY_FILE`, `TRUSTED_PROXY`, `KEEP_EMAILS_DAYS` |
| 2. Migrations | `vp run migrate`, with a lock in the database, so two of them take turns. The page and the worker refuse to start on a database that is behind, and `/readyz` says so when it happens later |
| 3. Logs | JSON lines on the standard output. An entry is written only when it has exactly the allowed fields, everything else is dropped or replaced by a fixed text. Tests with marked secrets for the page and the worker, also with a failing database and a failing Google |
| 4. Health | `/healthz` and `/readyz`. `/readyz` says how many seconds the oldest due check is late |
| 5. Stopping | Page and worker end by themselves, after 8 seconds at the latest. A second signal ends them at once. Tests with the real programs measure the time |
| 6. Limits and headers | For each address and minute: 60 requests for the sign-in, 300 changes, 120 questions about the health. Every answer has the security headers, also the one to a broken request |
| 7. Old emails | The program that checks the emails deletes old conversations and their results at its start and every 24 hours. Marks stay. The page says so before the sign-in, in the menu and beside the origin of the list |

| Check | Result |
| --- | --- |
| `vp run verify` | 5,964 tests pass |
| `vp run store-check` with a real Postgres | 128 tests pass |
| `vp run cases`, `vp run list`, `vp run list --finder rules` | The same output as before this phase |
| Page in Chrome, invented emails | List, mark, undo and the window "Waiting on someone" at 1440, 1024 and 500. The console was empty and no rule of the Content-Security-Policy was broken |
| Page in Chrome, invented Google on another port | The way to the invented Google and back at 1440. List and menu at 1440, 1024 and 500, a mark and the sign-out at 500. The console of the page was empty. After the last changes of Phase 5 were joined, only the width 1024 was looked at again. The menu text while no worker runs was not seen, only tested |

**What differs from the plan**

- **The headers are set by our own code, not by `@fastify/helmet`.** They were already stricter than its usual ones, and they must also be on answers that Fastify does not send. New are `Cross-Origin-Opener-Policy`, `X-Frame-Options` and, only for an https address that is not this computer, `Strict-Transport-Security`.
- **The trial needs no exception in the Content-Security-Policy.** The sign-in is a link and not a form, so `form-action 'none'` stays everywhere.
- **Only a database that is behind stops the start.** One that cannot be reached does not, because it may come back. The page then answers with an error, and `/readyz` with 503.
- **The folder database still changes its own tables at the start,** because only one program opens it. `vp run migrate` says that there is nothing to do.
- **The other commands also refuse a server database that is behind,** for example `vp run list`.
- **`KEEP_EMAILS_DAYS` starts at 31.** Fewer days would delete emails that the next check fetches again.
- **The forced end comes after 8 seconds, not after 10,** so that it comes before the end that a container forces.
- **Text for the person at the terminal goes to the error output now,** so that the standard output holds only JSON lines.
- **While no worker runs, the menu says that old conversations are not deleted either.** The sentence about the days would not be true then.

**Open on purpose**

- **The page listens only on `127.0.0.1`.** Tasks 8 and 9 need a setting for the address on which it listens. The proxy must pass on the `Host` header.
- **Only `TOKEN_KEY` can come from a file.** `TOKEN_KEY_BEFORE`, `GOOGLE_CLIENT_SECRET`, `ANTHROPIC_API_KEY` and `DATABASE_URL` cannot.
- **The worker has no health route.** That it stands still is seen only in `/readyz` of the page, which stays at 200 then.
- **`/readyz` notices a database that hangs only after the time limits of the connection,** 10 seconds to connect and 30 seconds for an answer.
- **The limits count in the memory of one process.** A second page would count for itself. They can be changed only in the code.
- **A broken HTTP request is not counted,** but its connection is closed. The page with invented emails ignores `TRUSTED_PROXY`.
- **A check that is cut off by the stop keeps its lock,** so the next one for this person can wait up to 10 minutes.
- **The texts that Fastify writes about its own problems are not in the log,** only that there was one. This makes a search for a fault harder.
- **All reports have the level `error`,** also an expected one such as a refused sign-in.
- **The address, the sealed permission and the marks of people who do not come back stay.** Only their emails and results are deleted.
- **The tests of the page start many databases at the same time.** On a computer with much other work, the start of one can take longer than its limit of 10 seconds. This happened in 2 runs. The same files passed alone, and no limit was raised.

**Not tried:** a real proxy, a container, Safari and Firefox, `Strict-Transport-Security` in a browser, and the real Google.

## Results of the second half (29 December 2026)

Tasks 8 to 11 are built. Everything was tested with the invented Google, invented secrets and the word rules. No real Google call and no paid run was made.

| Task | What there is now |
| --- | --- |
| Preparation | `LISTEN_ADDRESS`. Every secret can come from a file. `/readyz` answers 503 when the worker is dead or the checks are badly late: the worker writes a sign of life into the database every 30 seconds |
| 8. Images | One Dockerfile for `server`, `worker` and, only for the trial, `invented-google`. `vp run image-check` searches every layer |
| 9. Compose | `deploy/compose.yaml` for a team, `deploy/compose.trial.yaml` on top of it for the trial. `vp run trial-up`, `trial-check` and `trial-down` |
| 10. Backups | `vp run backup` and `vp run backup-check`, tested by `vp run backup-test` |
| 11. Texts | "Run it for a team" in the README, the checklist, and [docs/operations.md](../operations.md). The commands in both were run on a copy of the containers, except those at Google and `git pull` |

**One address for the invented Google.** The browser and the containers both use `http://invented-google.localhost:8090`. A browser leads every name below `localhost` to its own computer, where Docker publishes the port. Inside of Docker the same name is an alias of the container, with the same port.

**The unstable tests.** Each test process with a database needs 1.4 GB. One package started 9 of them at once, and 4 packages run together, so the computer moved 8.9 GB of memory to the disk. Now at most three run at once in a package. That costs no time: 45.8 seconds before and after. The limits for one start and one test were raised to 30 and 20 seconds, with the measurements in the commits.

**What `vp run trial-check` proves through Caddy**

- The sign-in, the list, a mark, a new email that the worker finds, the sign-out and the deletion.
- The page refuses another `Host`, so the proxy passes it on.
- One address gets 60 sign-ins in a minute, also when it invents `X-Forwarded-For`. Another address behind the same proxy is not limited by that.
- `docker compose stop` ends the page and the worker with 0 within 10 seconds.
- No log of any container holds a secret, a cookie, a code, an address or a question.

**Looked at in Chrome through Caddy:** the sign-in and the list at 1440, the list at 1024 and at 500. A new question appeared by itself in the open page. The console of the page was empty. This was before the last changes to the paid checks were joined. After them, only `vp run trial-check` went through the page again. `Strict-Transport-Security` was seen with `curl` at a name that is not `localhost`.

**What differs from the plan**

- **Postgres in the compose file has its own certificate.** The tool refuses a server on another computer without a checked certificate, and a container counts as one. This rule was not made weaker.
- **There is a third image,** for the invented Google. A team never builds it.
- **The images take Node.js from the official image, but the system from Debian,** so npm and its tools are not in them.
- **The programs in the images start with `--needs-server`.** With it, the page and the migrations refuse the folder database.
- **The commands that need Docker have their own package,** `apps/operations`. `vp run store-check` moved there and uses the Postgres version of a team.
- **`vp run backup` runs `pg_dump` inside of a container,** so this computer needs no Postgres programs.

**Solved from the first half:** the listen address, secrets from files, the sign of the worker in `/readyz`, the unstable start of the test databases, and a real proxy.

**Open on purpose**

- **Claude is not connected in the compose file.** Real emails may not go there before the checklist is done.
- **Backups are not encrypted, not planned for each day by the tool, and never deleted by it.**
- **Changing the token key in containers means that everybody signs in again.** `TOKEN_KEY_BEFORE` is not in the compose file.
- **`up --wait` reports success when the worker has a wrong setting.** `/readyz` and `docker compose ps` show it.
- **`pg_dump` of version 17 cannot read a newer Postgres server.**
- **The page is away during an update,** and there is one page and one worker on one computer.
- **The pinned images get no security updates by themselves.** Somebody must raise the versions.
- **After a new start of the invented Google in the trial, the sign-in fails until the page starts again,** because it makes a new key each time. The real Google announces a new key before it uses it.

**Never tried:** a cloud, a real domain with a public certificate, the real Google through Caddy, real Claude, a Linux computer as the host, a processor of another kind than ARM, Safari and Firefox, and more than two people at the same time.

## Reviews and fixes (29 December 2026)

Two AI agents reviewed the whole phase, each without knowing the other: one for security, one for the code. They found nothing critical and nothing high, 5 medium and 20 low problems. All are fixed, each with a test that failed before or that fails when the fix is taken out.

**Security review**

| Finding | What was done |
| --- | --- |
| Medium: 1,020 started sign-ins pushed a real person's sign-in out of the table, so nobody could sign in | A started sign-in is now in a sealed cookie of the browser, not in the database. The table `sign_in_attempt` is gone (migration 0007) |
| Another web page could use up the sign-in limit of an office | An answer of Google without an own started sign-in is not counted, and it touches nothing |
| A signed-in person could go around the limit with `/api/sign%2Din` | The limit is chosen by the route, not by the written address |
| Broken and unfinished connections stayed open | They are closed after the answer, and after 30 seconds at the latest |
| `TRUSTED_PROXY=::ffff:0:0/96` trusted every IPv4 address | A network must be small: /8 with IPv4 in both spellings, /32 with IPv6 |
| A restored backup brought ended sessions back | `vp run after-restore` ends them all. The guide has it as a step, and says why |
| The guide said that the database password "alone opens nothing" | Corrected, with the steps to change it. The page and the worker have a user without rights, the database takes only encrypted connections, and the page believes only the fixed address of Caddy |
| Requests with invented sessions had no limit | 600 in a minute for each address. The page remembers for 5 minutes which sessions the database knew, at most 1,000 of them. A remembered session is neither counted nor stopped by this limit, and the database still checks it at each request. Any other session, also a real one after 5 minutes without a request or after a new start of the page, counts until the database knows it, and is refused while its address is over the limit |

**Code review**

| Finding | What was done |
| --- | --- |
| Medium: a question that waited for longer than 30 days disappeared, although the page said 90 | See "Conversations that Gmail does not list any more" below |
| Medium: a conversation whose newest email has no text could be deleted, fetched and paid again every day | The time of the newest email is kept, also when that email has no text (migration 0008) |
| Medium: a warning of Postgres made `vp run backup` fail | The warning is shown, and the backup is made |
| Medium: no test noticed when nobody started the removal of old emails | There is one now |
| `backup-check` was silent about a newer unfinished backup and about the age | It fails, and it says the age |
| One changed bit in a backup could pass | A checksum is kept beside the backup and compared |
| A sign of life from the future hid a dead worker | More than 2 minutes ahead is a problem |
| A database newer than the program was accepted | The programs, `vp run migrate` and the folder database refuse it |
| A sign-in page of a guest network counted as a paid answer of Claude | It costs nothing, and the rest of the load is not sent |
| Missing tests: the time limits of a call to Claude, the length of the window of the limits, the key of Claude from a file, the files in `deploy/`, the lock of `vp run migrate` | Added. All run in `vp run verify` |
| `/readyz` after a restore, two texts and one time plan outside of the core, a test that depended on the speed of the computer | Corrected |

**Conversations that Gmail does not list any more.** Each check asks Gmail for the last 30 days. A conversation that is missing in the answer is deleted only while its last email is less than 29 days old: then its label was removed or it was deleted in Gmail. An older one has only aged out. It stays with its results and marks until `KEEP_EMAILS_DAYS`. One day is left as a margin, because Gmail does not say at which hour its days end. After a change of `GMAIL_LABEL`, only conversations with the new label stay.

**The sealed cookie of a sign-in.** AES-256-GCM, with a key that is derived from `TOKEN_KEY` only for this purpose. It counts for 5 minutes and is removed after the answer of Google. During a change of the key, the old one still opens it. An answer that was used is remembered in the memory of the page for 5 minutes, at most 1,000 of them, and is refused a second time.

**How it was checked**

| Check | Result |
| --- | --- |
| `vp run verify` | 6,363 tests pass |
| `vp run store-check` with a real Postgres | 126 tests pass |
| `vp run backup-test` | 11 tests pass |
| `vp run trial-check` through Caddy | Every line is ok. With the setting from before, a container beside Caddy got 70 of 70 sign-ins with invented addresses. Now it gets 60 |
| `vp run image-check` | Both images are fine |
| A restore on the trial, as in the guide | Without `after-restore`, the cookie of somebody who had signed out worked again. With it, it did not |
| New passwords for the database on the trial, as in the guide | `/readyz` answers 200 afterwards |

**Open on purpose**

- **A conversation whose label is removed after it aged out stays** until its last email is older than `KEEP_EMAILS_DAYS`. The tool cannot see such a change.
- **A conversation can still disappear early in two cases.** When its last email with the label is older than 30 days, but a newer email in it has no label. And when more than 200 conversations have the label: those that are not among the 200 newest are deleted.
- **After a new start of the page, only Google stops an answer that is used twice.** The memory of used answers is empty then. Google accepts each code once. Somebody would also need the sealed cookie of the same browser.
- **A page that already runs is not stopped when the database gets newer.** `/readyz` answers 503 then. The guide stops the programs first.
- **A database in a folder that is newer than the program** is refused when it is opened, not at the start of the page.
- **`vp run after-restore` works only with a Postgres server.** Whoever copies a folder back also gets its old sessions back.
- **Other tests in the core still have a time limit of 1 or 2 seconds.** The two that failed on a busy computer are changed.
- **The numbers of the network between Caddy and the page are fixed.** When they are taken on a computer, `FRONT_NETWORK` changes them.

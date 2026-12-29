# Open requests

A project manager at a renewable energy consulting firm runs about 20 projects, and some client emails never get a reply. This tool reads the emails, lists every question from outside the firm that nobody has answered yet, and shows who has waited longest.

It is a prototype. **All people and emails in this repository are invented.** It can also read your own Gmail: see [Your own Gmail](#your-own-gmail). It never sends or changes an email.

Why this problem: [docs/interview-answer.md](docs/interview-answer.md). How it is tested: [the plan](docs/plans/2026-12-27-open-requests-prototype.md).

It can also prepare the next step for each question: a reply, a message to the person who has the missing input, or a note that you must decide. See [Prepare replies](#prepare-replies).

**Try it in two minutes,** with Node 24 and [Vite+](https://viteplus.dev/guide/) installed:

1. Run `vp install` and then `vp run start` in the root of the repository.
2. Open http://127.0.0.1:4310.
3. Nothing in it is real: the people and emails are invented, and it needs no account, no key and no money.

## Set up

You need Node 24 and [Vite+](https://viteplus.dev/guide/), which gives you the `vp` command. Run everything in the root of the repository.

```bash
vp install
vp run start
```

Open the address that the terminal prints, normally http://127.0.0.1:4310. Press Control and C in the terminal to stop.

**After each update of this tool, run `vp install` again** before any other command, because the update can need other packages.

`vp run start` uses prepared answers, so it is free and needs no key. Three threads show a problem on purpose: one unclear question, one with words that are not in the email, and one thread that could not be checked.

**To use Claude,** put `ANTHROPIC_API_KEY=...` in a `.env` file in the root of the repository. Git ignores that file. The key stays in the server and is never sent to the browser.

**The database** needs no setup. Emails, results, drafts and your choices are kept in `data/database/` on this computer. To use another place, put `DATABASE_URL=...` in the `.env` file:

| `DATABASE_URL` | Where the data is kept |
| --- | --- |
| Not set | In `data/database/`, without a server |
| `file:///full/path/to/folder` | In another folder, without a server. Never use a shared folder |
| `postgres://user:password@host/name?sslmode=verify-full` | On a Postgres server, so several people see the same choices |

A server on another computer must use `sslmode=verify-full`, or the tool refuses the address. A server on this computer needs no `sslmode`. The simplest Postgres user is one who owns the database, because the next command creates a schema and tables.

**With a Postgres server, run `vp run migrate` once before the first start, and again after each update of this tool.** It creates or changes the tables. Stop the page and the worker for this time. They refuse to start on a database that is behind, and say so. A database in a folder needs no command: it updates itself when the tool opens it.

**If you used this tool before it had a database,** run `vp run import-files` once. It copies your old drafts into the database. Emails that an earlier version fetched are not used any more: see [Your own Gmail](#your-own-gmail).

## Commands

Run them in the root of the repository. Options follow the name of the command, without `--` in between.

| Command | What it does | Cost |
| --- | --- | --- |
| `vp run start` | Builds the page and shows it with prepared answers | Free |
| `vp run start --finder rules` | Shows the page with the word rules | Free |
| `vp run start --finder claude-haiku-5-5` | Shows the page with a Claude model. Checks only threads that are new or changed since the last check | **Paid** |
| `vp run start --mailbox gmail` | Shows the page with a sign-in. Each person sees their own Gmail, checked with the word rules. See [Your own Gmail](#your-own-gmail) | Free, unless you set `FINDER` and its limits. With `--finder rules` it is always free |
| `vp run worker` | Checks the emails of everybody who signed in, in the background. Needed only with a Postgres server: see [Checking in the background](#checking-in-the-background) | Free |
| `vp run migrate` | Brings the tables on the Postgres server in `DATABASE_URL` up to date. Run it before the first start and after each update. Running it again changes nothing | Free |
| `vp run start --port 4311` | Uses another port | Free |
| `vp run dev` | Shows the page with hot reload while you change it. Takes the data from a running `vp run start`, normally at port 4310. For another port: `DATA_PORT=4311 vp run dev` | Free |
| `vp run list` | Prints the list in the terminal, found by the word rules. Reads the invented emails only | Free |
| `vp run sign-in-trial` | Shows the page with a sign-in at an invented Google, at port 4312. It needs no settings, and nothing in it is real. The terminal also prints the address of a page with the button "A new email for Mia Berg arrives". The new question appears in the open page by itself, within about 2 minutes. Everything is deleted when you stop it | Free |
| `vp run import-files` | Copies the drafts of an older version from `data/drafts/drafts.json` into the database. It never replaces newer drafts and never deletes the file, so you can run it again | Free |
| `vp run score` | Compares the word rules with the known answers and saves the result in `apps/cli/results/` | Free |
| `vp run score --finder claude-haiku-5-5` | Does the same with a Claude model. `--runs 3` repeats it, and costs three times as much | **Paid** |
| `vp run agent` | Claude prepares drafts for the five questions that have waited longest and have no draft yet | **Paid** |
| `vp run agent-score` | Tests the agent on 25 invented requests and saves the result in `apps/cli/results/`. `--runs 3` costs three times as much | **Paid** |
| `vp run agent-score --set checked` | Does the same with the 24 requests of the first unseen test (`u` and `v` in `apps/cli/unseen/`). They are known now, so use them to check a change to the agent | **Paid** |
| `vp run agent-score --set unseen` | Does the same with the requests `w` and `x` in `apps/cli/unseen/`, which nobody used while building the agent. Without these files, the command says which one is missing and costs nothing. After a change to the agent because of them, they are no longer unseen | **Paid** |
| `vp run mcp` | Starts the MCP server. Claude Code or Claude Desktop normally does this for you | Free |
| `vp run cases` | Prints the invented emails and their known answers | Free |
| `vp run verify` | Checks format and lint, compiles every package and runs all tests. It does not check the format of Markdown files. Run it before every commit | Free |
| `vp run store-check` | Tests the database code with a real Postgres server in a container. Needs Docker. Run it before you commit a change to `packages/store` | Free |
| `vp run image-check` | Builds the two container images with marked secrets lying around, and searches every layer for them. Also checks that the programs run without rights and refuse to start without a database server. Needs Docker | Free |
| `vp run trial-up` | Starts everything a team needs in containers, with an invented Google and invented secrets: https://localhost:8443. Uses the ports 8443 and 8090 of this computer. Needs Docker. See [Run it for a team](#run-it-for-a-team) | Free |
| `vp run trial-check` | Goes through the running trial like a person: signs in, marks, waits for a new email, deletes, stops and starts. Takes up to 8 minutes | Free |
| `vp run trial-down` | Removes the trial with its database, images and secrets | Free |
| `vp run backup` | Writes a compressed backup of the Postgres database into `BACKUP_FOLDER`. Needs Docker | Free |
| `vp run backup-check` | Restores the newest backup into a temporary database, compares its checksum and the number of rows, and says how old it is. Needs Docker | Free |
| `vp run after-restore` | Ends the sessions that came back with a restored backup. See [When something goes wrong](docs/operations.md#a-backup-must-be-restored). Needs Docker | Free |
| `vp run backup-test` | Tests the commands for backups with a real Postgres server in a container. Needs Docker | Free |
| `vp check --fix` | Formats the files, except Markdown, and applies the safe lint fixes | Free |

A commit hook formats and lints the files you stage. `vp install` sets it up. It does not run the tests, so `vp run verify` stays your job.

`vp run agent` and `vp run agent-score` always cost money. In the other commands, only a finder name that starts with `claude-` does, as an option or in the setting `FINDER`. One run over the first 28 short threads with Claude Haiku 5.5 cost about half a US cent. Reloading the page costs nothing, and neither does a new start: the database keeps each result until the thread or the instructions for Claude change.

## The page

1. **On the left** you choose what to see: open questions, questions waiting on someone, cleared questions, and conversations that could not be checked. Below are the projects, with their number of questions in the chosen view. The bottom says where the emails come from and which finder made the list.
2. **In the middle** is the list, with the longest wait first. The coloured sign under a question names the next step: "Reply is ready", "Ask Clara Voss first" or "You decide". The buttons above the list show only one of these. The line under the title says how many questions have no prepared reply. The search field finds a name, a question or a subject. The cleared list starts with the newest change.
3. **On the right** is the open question: who asked, the prepared next step or a note that nothing is prepared, and the emails with the question highlighted. "Ask first" has two numbered messages: one for the person who has the answer, and one for the person who waits.
4. The buttons at the bottom clear the question: **Mark as answered**, **Waiting on someone** or **Not a question**. When you must ask somebody first, the main button already has the name, such as **Mark as waiting on Clara Voss**. The next question opens by itself. **Undo** goes back step by step, and stays until you close it. **Put back** returns an older question to the open list. A conversation that could not be checked has the button **I have read it**. When a new email arrives in it and it still cannot be checked, it comes back.

On a smaller screen the left side becomes a bar at the top. On a phone the open question covers the list, and **Back to the list** closes it. With the keyboard, Tab goes from part to part, Up and Down move in the list, and Escape closes the question on a phone.

**Shortcuts:** Ctrl+Enter presses the main button of the open question, and Ctrl+Z is **Undo** when you are not writing in a field. On a Mac, use Cmd. On a phone, the back button closes the question.

**When one conversation has more open questions,** the page names them above the emails, and one click opens each. "Show the question in the email" goes to the marked words.

**Copy** puts one message on your clipboard. The small button beside the address copies only the address. Both send nothing, and the question stays on the list until you clear it. When somebody else gets a copy, a line above the message says who, and quotes the words that asked for it. "Show the sources" opens the lines that the draft is based on, with the quoted words marked.

"Check this" means that a person must decide: it is unclear if the question was answered, or the quoted words are not in the email.

**Your choices are shared,** except with a sign-in: then they belong to your own mailbox, and nobody else sees them. The server saves them in the database, so everybody who uses the same database sees them, also in another browser. They include the text of the question. The page loads the choices of others when it opens and when you come back to its window. When somebody else was faster, the page tells you and lets you choose: **Keep theirs** or **Use mine**. The browser itself remembers only the chosen project. There are no names yet, so the page says "Somebody else".

If the page says "Your choices are not saved", it also says why. They stay on the screen, and the page tries again with your next choice. If a finder quotes a question with other words after a restart, the question counts as new and appears again.

## Architecture and flow

**Who decides and who does.** Every arrow points towards the core, which has no side effects.

```mermaid
flowchart TB
  subgraph Programs["Programs (apps/)"]
    web["web: the page (Vue)"]
    server["server: page, data, sign-in (Fastify)"]
    worker["worker: background checks"]
    cli["cli: terminal commands"]
    mcp["mcp: MCP server"]
  end

  subgraph Shell["Shell: does things (packages/)"]
    gmail["gmail: Google sign-in, read threads"]
    sync["sync: check mailboxes that are due"]
    mailbox["mailbox: check threads with a finder"]
    agent["agent: prepare replies"]
    store["store: database (Drizzle)"]
  end

  subgraph Core["Core: only decides, no side effects"]
    core["core: rules, scoring, page state, texts"]
    cases["cases: invented emails and known answers"]
  end

  subgraph Outside["Outside systems"]
    G[("Gmail")]
    C[("Claude")]
    DB[("Postgres or folder database")]
  end

  web -->|HTTP| server
  server --> sync
  server --> mailbox
  worker --> sync
  cli --> mailbox
  cli --> agent
  mcp --> agent
  sync --> gmail
  sync --> store
  mailbox --> store
  agent --> mailbox
  gmail --> G
  mailbox --> C
  agent --> C
  store --> DB
  Shell --> Core
  Programs --> Core
```

**From an email to a reply.** The spending limits and the failure paths are left out here.

```mermaid
sequenceDiagram
  actor Person
  participant Page
  participant Server
  participant Worker as Worker (background)
  participant Gmail
  participant Finder as Finder (rules or Claude)
  participant Core as Core rules
  participant DB as Database

  Person->>Page: Sign in with Google (read-only, one label)
  Page->>Server: Start sign-in
  Server->>DB: Save the sealed permission
  loop Every few minutes
    Worker->>Gmail: Which threads changed?
    Gmail-->>Worker: Threads with the label
    Worker->>DB: Save the emails
  end
  Page->>Server: Give me my list
  Server->>DB: Read threads and saved results
  Server->>Finder: Which questions are in the new threads?
  Finder-->>Server: Questions, each with a quote
  Server->>Core: Check quotes, find the project, count the days
  Core-->>Server: Open questions, longest wait first
  Server-->>Page: The list
  Person->>Page: Copy the reply, or mark as waiting
  Page->>Server: Save the mark
  Server->>DB: Store the mark
```

**Running it for a team.** The details are in [Run it for a team](#run-it-for-a-team).

```mermaid
flowchart LR
  B["Browser"] -->|HTTPS| Caddy
  subgraph Compose["Docker Compose"]
    Caddy --> S["server"]
    M["migrate, then rights (run once)"] --> P[("Postgres")]
    S --> P
    W["worker"] --> P
  end
  S -->|sign-in| Google[("Google")]
  W -->|read threads| Google
  S -->|new threads only| Claude[("Claude")]
```

## How it works

1. The mailbox hands over threads in one fixed format.
2. A finder lists the questions in each thread: prepared answers, word rules or Claude.
3. Fixed rules check that each quote is really in an email from outside the firm, find the project and count the days.
4. The server gives the list to the page. It makes the list of the invented emails once, when it starts, and the list of a signed-in person from the database each time the page asks. It reads the saved drafts again each time the page loads. Without `LISTEN_ADDRESS` it only answers on this computer. Without a sign-in, the only thing that the page can change is the mark of a listed question, such as "answered". With a sign-in, the emails are fetched in the background, and the page can also ask for new emails, sign out and delete the data of the person who is signed in.

| Folder | Job |
| --- | --- |
| `packages/core/` | Decides: rules, scoring, what the page shows and what each click changes. No side effects |
| `packages/cases/` | The invented emails, project files, contacts and roles, and their known answers. No side effects |
| `packages/store/` | Keeps emails, results, drafts, marks, people, sessions and the sealed Gmail permissions in the database. How to change a table: [its README](packages/store/README.md) |
| `packages/gmail/` | Signs people in at Google, reads their threads and withdraws the permission. Also has the invented Google for the trial and the tests |
| `packages/mailbox/` | Opens a mailbox and checks its threads with a finder: prepared answers, word rules or Claude |
| `packages/sync/` | Checks the mailboxes in the background: takes the next one that is due, fetches what changed, saves it and plans the next check |
| `packages/agent/` | The agent that prepares replies, and the request tools it uses |
| `apps/web/` | The page, in Vue. `src/components/` only show values and report clicks. `src/composables/` connect the page with the browser |
| `apps/server/` | Serves the page and its data, and signs people in. Without a Postgres server it also runs the checks in the background |
| `apps/worker/` | Runs the checks in the background as its own program, for a Postgres server |
| `apps/cli/` | The commands of the terminal, their saved `results/` and the `unseen/` test sets |
| `apps/mcp/` | Starts the MCP server |
| `apps/operations/` | The commands that need Docker: the checks of the images and of the database, the trial and the backups |
| `deploy/` | The settings of Docker Compose and Caddy for a team |
| `tooling/code-rules/` | The test that checks the code rules |

The repository is one workspace. pnpm links the packages, and Vite+ runs their tasks. A package is used as `@open-requests/<name>/<file>`, and nothing is built except the page.

The page is built with Vue, Tailwind CSS, Reka UI and VueUse. Its colours, sizes and font are in `apps/web/src/theme.css`. The server is Fastify.

The code rules are in [CLAUDE.md](CLAUDE.md), and `tooling/code-rules` checks three of them: no comments in TypeScript, Vue files and styles, a core without side effects, and no email text shown as HTML.

## The log

The page and the worker write their log to the standard output, one line of JSON for each event. What a person at the terminal should read, such as the address to open, goes to the standard error, so `> page.log` behind the command keeps the two apart.

| `event` | When | What the line holds |
| --- | --- | --- |
| `request` | Once for each request to the page | `method`, `route`, `status`, `durationInMilliseconds` and `requestId`. The route is the pattern, such as `/api/list`, and never the address that was asked for. The status is `null` when the browser left before the answer |
| `report` | When something could not be done | `text` says what, with a code such as `ECONNREFUSED`, and never with the message of a library. During a request the line has the same `requestId` as the line of the request |

Every line also has a `level` and a `time`. **No line holds an address, a name, a subject, a text of an email, a cookie, a token or the part of an address after the question mark.** Everything that is written goes through one rule in `packages/core/src/logEntry.ts`, which lets only these parts pass. Tests send marked words in every part of a request, and through failures of the database and of Google, and look for them in every line.

## Is it healthy?

A program that watches the page can ask two addresses. They need no session and answer under any name of the computer. They tell nothing about who uses the tool.

| Address | Answer |
| --- | --- |
| `/healthz` | `200` while the page runs, also without a database |
| `/readyz` | `200` when everything works, for example `{"isReady":true,"oldestDueCheckInSeconds":120}`. Otherwise `503` with one of the problems below, for example `{"isReady":false,"problem":"worker"}`, and the log says more |

| `problem` | What it means |
| --- | --- |
| `database` | The database does not answer |
| `migrations` | The database is behind the program. Run `vp run migrate` |
| `worker` | With a Postgres server only: the worker does not run. It writes a sign of life into the database every 30 seconds, and the last one is older than 2 minutes |
| `late-checks` | The oldest check that is due has waited for more than three times `CHECK_EVERY_MINUTES`. The worker runs, but cannot keep up |

`oldestDueCheckInSeconds` says how long the oldest check that is due has waited, or `null` when none is due.

**Watch `/readyz` to call a person, and use `/healthz` to decide whether the page gets visitors.** Without the worker the page still shows the earlier lists.

## Limits for each address

One address can send only so many requests in a minute. Then it gets the answer `429` with the seconds to wait, and other addresses go on.

| Requests | Most in a minute |
| --- | --- |
| Sign-in. One sign-in needs two to four | 60 |
| Changes, such as a mark, "Check for new email" or a deletion | 300 |
| `/readyz` | 120 |

An office behind one address shares these numbers. To change them, edit `MOST_REQUESTS_PER_MINUTE` in `packages/core/src/localServer.ts`. The page counts in its own memory, so a new start begins at zero.

## How it stops

Control and C, or the signal `SIGTERM`, stops the page and the worker in this order: no new requests, answers that are running are finished for at most 3 seconds, a running check of a mailbox gives its work back, the database closes, and the program ends with 0. When that takes longer than 8 seconds, for example because the database does not answer any more, the program ends with 1. A second signal ends it at once. A check that was cut off starts again after at most 10 minutes.

## Your own Gmail

People can sign in with Google and see which questions in their own emails are still open. Read [Before real email is used](#before-real-email-is-used) first, and ask your firm before you use work emails.

There are two ways to start the page:

| Command | Who sees what |
| --- | --- |
| `vp run start` | No sign-in. Everybody sees the invented emails |
| `vp run start --mailbox gmail` | Everybody signs in with Google and sees only their own emails, choices and results |

To look at the sign-in first without a Google account, run `vp run sign-in-trial`.

**Set up once.** You need a Google account and the [Google Cloud console](https://console.cloud.google.com/).

1. Create a project: open the menu, IAM & Admin, Create a Project.
2. Enable the Gmail API: open the menu, APIs & Services, Library, search for "Gmail API" and click Enable.
3. Set up the consent screen: open the menu, Google Auth platform, Branding, and click Get started. Enter a name and your email address. Under Audience, choose External. A firm with its own Google Workspace chooses Internal, and then skips step 5.
4. Name what the tool asks for: in Google Auth platform, open Data Access, click Add or remove scopes and add `openid`, `email` (shown as `.../auth/userinfo.email`) and `https://www.googleapis.com/auth/gmail.readonly`.
5. Add the people who may test: in Google Auth platform, open Audience. The publishing status must be Testing. Click Add users under Test users and enter the Gmail address of each person.
6. Create the client: in Google Auth platform, open Clients, click Create client and choose the application type **"Web application"**. Under Authorized redirect URIs, add `<PUBLIC_ADDRESS>/api/sign-in/answer`. Without the setting `PUBLIC_ADDRESS` this is `http://127.0.0.1:4310/api/sign-in/answer`. Click Create, and copy the client ID and the client secret now, because Google shows the whole secret only once.

   A "Desktop app" client of an earlier version does not work here. Create a new one.
7. Put the settings into the `.env` file in the root of the repository.

| Setting | What it is |
| --- | --- |
| `GOOGLE_CLIENT_ID` | The client ID of step 6 |
| `GOOGLE_CLIENT_SECRET` | The client secret of step 6 |
| `TOKEN_KEY` | The key that seals the Gmail permission of each person in the database. Make one with `openssl rand -base64 32` |
| `SIGN_IN_ADDRESSES` | The Google addresses of the people who may sign in, separated by commas. Nobody else can |
| `GMAIL_LABEL` | The name of the Gmail label. Only threads with this label are read, for everybody. After a change, the emails of the new label are fetched when a person opens the page |
| `FIRM_DOMAIN` | Can be left out. The email domain of the firm, for example `firm.example`. People with such an address count as colleagues. Without it, everybody except the owner of the mailbox counts as outside. Never use a public domain such as gmail.com |
| `PUBLIC_ADDRESS` | Can be left out. The address that people open, without a path, for example `http://localhost:4310`. Without it: `http://127.0.0.1` and the port. Only `localhost` and `127.0.0.1` can have `http` |
| `CHECK_EVERY_MINUTES` | Can be left out. How often the emails of each person are checked in the background, from 5 to 1440 minutes. Without it: 15 |
| `TRUSTED_PROXY` | Can be left out. Only when a proxy stands before the page: its address, for example `10.0.0.7` or the network `10.0.0.0/24`, or more of them separated by commas. A network can be /8 at most, and /32 with IPv6. The page then believes what the proxy writes about the address of the visitor in `X-Forwarded-For`. Without it, all visitors behind a proxy share one limit. Name only your own proxy: whoever is named here can pretend to be any address. The proxy must pass on the `Host` header as it came |
| `LISTEN_ADDRESS` | Can be left out. The IP address of this computer on which the page takes requests, or `0.0.0.0` for all of them. Without it: `127.0.0.1`, so only programs on this computer reach it. Only a container needs another one. The page with invented emails ignores it, because it has no sign-in |
| `KEEP_EMAILS_DAYS` | Can be left out. A conversation is deleted here this many days after its last email, from 31 to 3650. Without it: 90. See [Checking in the background](#checking-in-the-background) |
| `FINDER` | Leave it out for real emails until the list in [Before real email is used](#before-real-email-is-used) is done. The name of a Claude model, for example `claude-haiku-5-5`. **It then sends the emails of everybody who signs in to Claude, and costs money.** It works only together with `ANTHROPIC_API_KEY` and the next two settings, and the program refuses to start without them, except with `--finder rules`, which never calls Claude. It also refuses `ANTHROPIC_LOG`, because the library of Claude would then print the emails |
| `AI_LIMIT_PER_PERSON_AND_DAY` | The most that Claude may cost for one person on one day, in whole US cents from 1 to 1000. A model in `FINDER` needs it. How much is sensible: see [Checking in the background](#checking-in-the-background) |
| `AI_LIMIT_PER_DAY` | The most that Claude may cost on one day for everybody together, in whole US cents from 1 to 10000. A model in `FINDER` needs it. This sum belongs to no person, so it stays when somebody deletes their emails here and signs in again |
| `TOKEN_KEY_BEFORE` | Only while you change the key: see below |

**Secrets can come from files,** for example from Docker secrets. Add `_FILE` to the name of the setting, and give the full path of a file that holds the secret and nothing else: `GOOGLE_CLIENT_SECRET_FILE`, `TOKEN_KEY_FILE`, `TOKEN_KEY_BEFORE_FILE`, `ANTHROPIC_API_KEY_FILE` and `DATABASE_URL_FILE`. Set the secret or its file, never both. `DATABASE_URL_FILE` works for every command, and `ANTHROPIC_API_KEY_FILE` only for `vp run start`.

**Then use it.**

1. In Gmail, each person makes the label and gives it to the emails that should be checked. Private emails and newsletters without the label stay in Gmail.
2. Run `vp run start --mailbox gmail` and open exactly the address that the terminal prints.
3. Click "Sign in with Google" and allow the access to Gmail. In Testing, Google warns that it has not verified the app.
4. The tool fetches the threads with the label that have an email in the last 30 days, at most 200. The list opens by itself. A thread that Google does not hand over, or that has an unknown form, is left out, and the page says how many are missing. Google allows about 50 threads per minute, so the first time can take a few minutes.

The menu with your address has three entries:

| Entry | What it does |
| --- | --- |
| Check for new email | Checks now instead of at the next planned time, at most every 5 minutes. After a check that failed, you can try again after one minute |
| Sign out | Ends the session in this browser. Your emails and the permission stay, so the next sign-in is quick. **Your emails are still checked in the background** |
| Delete my emails and sign out | Deletes your fetched emails, results, choices and the saved permission from the database, ends all your sessions, stops the checks in the background, and withdraws the permission at Google. Your emails in Gmail stay as they are. What can stay for some time is explained below |

A session ends after 60 minutes without use, and after 8 hours at the latest. An open page asks for news once a minute, which counts as use. It stops asking after 5 minutes without a movement of the mouse or a key, and while its window is hidden. Only while the first emails are fetched does it go on without a movement, because the list then opens by itself.

### Checking in the background

The emails of each person are checked every 15 minutes, or as often as `CHECK_EVERY_MINUTES` says. An open page shows new questions by itself. A note above the list says how many arrived, and its button "Show" opens them one by one.

| Where the data is kept | What checks the emails |
| --- | --- |
| In a folder, which is the normal case | `vp run start --mailbox gmail` does it itself. Nothing is checked while it is stopped |
| On a Postgres server | `vp run worker`, a second program that must run beside the page. It reads the same `.env` file. When it does not run, the page and its menu say after 5 minutes that the emails are not checked |

- **What is checked:** only threads with the label. The tool asks Google which threads have the label now, and reads only those that are new or changed. The first time, after a change of the label and every 7 days, it reads everything again. A thread that lost the label or was deleted in Gmail leaves the list and the database at the next check, while its last email is less than 29 days old. After that Gmail does not list it any more, so the tool cannot see such a change. The thread then stays with its results and choices, because a question that waits for long is the one that must not disappear. It leaves when its last email is older than `KEEP_EMAILS_DAYS`. After a change of the label only threads with the new label stay.
- **For whom:** for people who signed in within the last 14 days and are in `SIGN_IN_ADDRESSES`. Whoever comes back later signs in, and the checks go on.
- **How a person stops it:** with "Delete my emails and sign out". Signing out does not stop it. Without a new sign-in it ends after 14 days, and the emails that were fetched stay in the database until they are older than `KEEP_EMAILS_DAYS`. The sign-in screen and the menu say this too.
- **Old emails are deleted** by the same program that checks the emails, when it starts and once a day. A conversation goes with its results when its last email is older than `KEEP_EMAILS_DAYS`. This also happens for people who do not sign in any more, and nothing is deleted in Gmail. Your choices stay, with the text of the question. The page says for how many days emails are kept.
- **When a check fails,** the tool tries again after 1, 2, 4, 8 and 16 minutes, and then at the usual time. The page keeps the earlier list and shows a quiet note with "Try again". When only a person can solve the problem, for example because Google ended the permission, the checks stop until that person signs in again or a try with the button works. The menu then says so, with the reason and what to do.
- **After you change a setting or update this tool,** start the page and the worker again. After an update, run `vp install` between stopping and starting them, and with a Postgres server then also `vp run migrate`.
- **After a deletion** the next sign-in fetches everything again, so each "delete and sign in" costs a full fetch at Google.

**With Claude instead of the word rules,** each conversation is checked once, when a person opens the list, and again only after it changed. So the first list can take some minutes. One limit counts for each person and one for everybody together, on each day in UTC. When one of them is reached, the other conversations are listed as not checked until the next day.

- **The limits are the most that is spent,** calculated with the prices in `packages/core/src/aiSpending.ts`. Compare these with the current prices of Anthropic before you use this. Before each check the highest possible price is counted, and the check starts only when it still fits. After the check the real price replaces it. So a little of the limit can stay unused, and for a moment more is counted than was spent. When only the running checks of another person take the place in the limit, the page says that other conversations are being checked right now. Opening it again after a few minutes then helps. A real price above the counted one is written into the log.
- **The highest possible price of one conversation** is 0.9 to 1.7 cents with `claude-haiku-5-5`, 17 to 33 cents with `claude-sonnet-5-6` and 34 to 66 cents with `claude-opus-5-6`. A limit below it means that the conversation is never checked, and the page says so. The real price is normally much lower.
- **A conversation above 80,000 bytes,** which is about 80,000 letters in English, is not sent and costs nothing. The page says that it is too long.
- **When Claude cannot be reached or refuses the service,** for example because of a wrong key or too many requests, nothing is counted, the other conversations of this visit are not sent, and the page says so. The page also names the reason when the spending limit in your account at Anthropic is reached. Raise it there, and the next visit checks everything that is left.
- **When Claude refuses one conversation,** nothing is counted either. If Claude answered a later one of the same visit, the reason is this conversation, and it is not sent again on the same day. Otherwise it is sent again at the next visit.
- **When a request breaks off and nobody knows what Claude did,** the highest possible price stays counted, and this conversation is not sent again on the same day. The same price stays counted when the program is stopped during a check or when an answer comes without usable numbers of tokens. An answer that cannot be used costs its real price, and that conversation is not checked again on the same day.
- **A call of Claude ends after 60 seconds without any sign of life, and after 3 minutes in any case.** An answer has at most 16,000 tokens, so 3 minutes are enough at about 90 tokens per second. Most answers are much shorter. After such an end the rest of the visit is not sent, so nobody waits for one silent call after the other.

**What you should know**

- **It only reads.** The permission does not allow this tool to send, change or delete an email.
- **The Gmail permission is sealed with `TOKEN_KEY`, but the emails are not encrypted.** They are readable text in the database. Everybody who can open the database can read the emails of all people. Everybody who has the database and the key can also read their Gmail.
- **To change the key,** make a new one for `TOKEN_KEY`, put the old one into `TOKEN_KEY_BEFORE` and start the page again. The permission of a person is sealed with the new key when their emails are checked the next time. Remove `TOKEN_KEY_BEFORE` when that has happened for everybody. A person whose emails were not checked in the meantime must sign in again.
- **If somebody else may have seen the key,** a new key alone does not help: with a copy of the database, the old key still opens the old Gmail permissions, and Google still accepts them. Do this in this order, and change the key last:
  1. Everybody who signed in chooses "Delete my emails and sign out". Whoever cannot do that removes the app in [their Google Account](https://myaccount.google.com/linkedapps). Only this ends the permission at Google.
  2. In the Google Cloud console, open Clients in Google Auth platform, make a new client secret, put it into `GOOGLE_CLIENT_SECRET` and delete the old secret there. Without the old secret, a stolen permission cannot be used.
  3. Make a new `TOKEN_KEY`, leave out `TOKEN_KEY_BEFORE` and start the page again. Then everybody signs in again.
- **To stop somebody's access,** remove the address from `SIGN_IN_ADDRESSES` and start the page and the worker again. Then the emails of that person are not checked any more, but those that were fetched stay in the database until they are older than `KEEP_EMAILS_DAYS`. Ask the person to choose "Delete my emails and sign out" first.
- **Deleted text can stay in files for some time.** "Delete my emails and sign out" removes everything of you from the tables. Without a Postgres server, the tool also writes the table files again without your data, but the log of the database in `data/database/pg_wal` can keep parts of it until new data overwrites them. On a Postgres server, the server decides when it overwrites the files. Backups keep what they have. To remove everything at once, see [Delete everything](#delete-everything).
- **Old emails leave the database only while the program that checks them runs.** Each check removes the threads that were deleted or lost the label in Gmail while their last email was less than 29 days old. When the checks of a person have stopped, for example 14 days after the last sign-in, their last emails stay until they are older than `KEEP_EMAILS_DAYS`. Your choices stay longer, with the text of the question, until you delete your data.
- **While the Google project is in Testing, Google ends the permission after 7 days.** Then the page asks the person to sign in again. The earlier emails stay on the list.
- **The word rules are free and stay on this computer,** but they only notice question marks and count every later reply from inside as an answer. Claude can check real emails only when `FINDER`, `AI_LIMIT_PER_PERSON_AND_DAY` and `AI_LIMIT_PER_DAY` are all set. This was tested with an invented finder only, never with real emails or a paid run.
- **Earlier emails that are repeated in a reply are left out.** This works for English, German, Dutch, French and Spanish mail programs. Text that somebody writes below the start of such a repeated email is lost too.
- **Attachments are not read.** An email without readable text is left out, also when it is your answer. Its question then stays open.
- **There are no projects, project files or prepared replies for real emails yet.** `vp run list`, `vp run agent` and the MCP server read the invented emails only.
- **Without `LISTEN_ADDRESS` the page answers only on this computer,** so everybody must open it there. Use an address with `http` only on a computer that nobody else uses. A browser sends the cookie of your session to every program that answers at `http://127.0.0.1`, whatever its port is. Another program on this computer, or another user of it, can then use your session until it ends. While you are signed in, do not open a local page of a program that you do not trust in the same browser.
- **It was tried with Chrome only.** Safari may refuse the sign-in at an address with `http`, because the cookies are marked as secure.

**If you used the commands `gmail-connect` and `gmail-fetch` of an earlier version,** delete the folder `data/mail` by hand. It can hold a Gmail permission that is not encrypted, and emails. The tool does not read it any more. Also remove the old app in [your Google Account](https://myaccount.google.com/linkedapps). The emails that were fetched then stay in the database, and the page does not show them. To remove them too, see [Delete everything](#delete-everything).

### Delete everything

This deletes the data of all people, and all drafts and choices. To delete only your own data, use the menu in the page. Stop the page and all other commands first.

1. Delete the folders `data/database`, `data/mail` and `data/drafts`. If `DATABASE_URL` names another folder, delete that one too.
2. If you use a Postgres server, run this in its database. It empties the tables of this tool:

   ```sql
   truncate table thread, thread_check, draft, mark, person, gmail_connection, session, job, worker_sign, spending, spending_of_everybody;
   ```
3. Everybody who signed in removes the app in [their Google Account](https://myaccount.google.com/linkedapps), because this way does not withdraw the permission at Google.
4. Backups of `data/` or of the server, and the files in `BACKUP_FOLDER`, still have the emails. Delete them too.

If you [run it for a team](#run-it-for-a-team), the database, the certificates and the containers go with `docker compose --env-file ~/open-requests/settings.env --file deploy/compose.yaml down --volumes`. Do step 3 before, and delete the backups.

## Run it for a team

This starts everything on one computer with Docker: the page, the worker, a Postgres database, and Caddy, which gives the page its HTTPS address. Only Caddy can be reached from outside.

**Look at it first.** Nothing in the trial is real, and it needs no settings:

```bash
vp run trial-up
vp run trial-check
vp run trial-down
```

Open https://localhost:8443 after the first command. The browser warns once, because the certificate was made on this computer. The invented Google is at port 8090. The first start takes some minutes, and Docker needs about 3 GB of free room. When it says "No space left on device", the disk of Docker is full: remove images there that you do not need. `trial-check` can take 8 minutes and deletes the data of the invented people. `trial-down` removes the containers, the database, the images and the invented secrets.

**Before you use it with real people,** go through [Before real email is used](#before-real-email-is-used). You need:

- A computer with Docker, and with Node 24 and Vite+ for the backups.
- A name for the page under a real domain, such as `requests.firm.example`, that leads to this computer. Google accepts no invented ending such as `.internal`.
- A Google client from [Your own Gmail](#your-own-gmail), steps 1 to 6. The redirect URI is `https://requests.firm.example/api/sign-in/answer`.

**1. Make the secrets,** in a folder outside of this repository. The command `cat` waits: paste the client secret of Google, press Enter, then Control and D.

```bash
mkdir -p ~/open-requests/secrets
chmod 700 ~/open-requests ~/open-requests/secrets
cd ~/open-requests/secrets
openssl rand -hex 24 > database-password
openssl rand -hex 24 > program-password
echo "postgres://open_requests:$(cat database-password)@database/open_requests?sslmode=verify-full&sslrootcert=/certificate/database.crt" > database-url
echo "postgres://open_requests_program:$(cat program-password)@database/open_requests?sslmode=verify-full&sslrootcert=/certificate/database.crt" > program-database-url
openssl rand -base64 32 > token-key
cat > google-client-secret
chmod 444 *
cd -
```

There are two passwords, because the database has two users. `open_requests` may do everything, and only the short steps at the start use it. `open_requests_program` can read and change the rows, and the page and the worker use only that one. The files are readable, because the programs in the containers run as another user. The folder is closed, so other users of the computer cannot reach them. **Keep a copy of `token-key` in a safe place, apart from the backups.**

**2. Write the settings** into `~/open-requests/settings.env`. They mean the same as in [Your own Gmail](#your-own-gmail).

```bash
PUBLIC_ADDRESS=https://requests.firm.example
SECRETS_FOLDER=/home/you/open-requests/secrets
GOOGLE_CLIENT_ID=the-client-id-from-google
SIGN_IN_ADDRESSES=mia@firm.example,tom@firm.example
GMAIL_LABEL=Clients
FIRM_DOMAIN=firm.example
```

`CHECK_EVERY_MINUTES` and `KEEP_EMAILS_DAYS` can be added. For another port than 443, set `HTTPS_PORT=8443` and write the same port into `PUBLIC_ADDRESS`. `HTTPS_ON=127.0.0.1` lets only this computer open the page. The network between Caddy and the page has the addresses `10.213.47.*`. When something else of yours has them already, choose others with the first three numbers: `FRONT_NETWORK=10.213.99`. A variable with the same name in your terminal wins over this file.

**3. Start it,** in the root of this repository:

```bash
docker compose --env-file ~/open-requests/settings.env --file deploy/compose.yaml up --build --detach --wait
curl https://requests.firm.example/readyz
```

The answer is `{"isReady":true,"oldestDueCheckInSeconds":null}`. Then sign in yourself first.

**The certificate:** Caddy gets it by itself from a public authority. For that, port 443 must be reachable from the internet under this name. This was not tried yet. For a page that only your own network can reach, add your own certificate with [`tls`](https://caddyserver.com/docs/caddyfile/directives/tls) in `deploy/Caddyfile`.

**4. Let a program watch `/readyz`** and call somebody when it does not answer 200. It also notices when the worker stands still. What to do then is in [When something goes wrong](docs/operations.md), together with updates, a full database and a leaked key.

**5. Make a backup every day.**

```bash
export BACKUP_FOLDER=/var/backups/open-requests DATABASE_CONTAINER=open-requests-database-1
vp run backup
vp run backup-check
```

`backup-check` compares the checksum of the newest backup, restores it into a new database without a network, compares the number of rows in each table, and removes that database again. It says how old the backup is. It fails when a newer backup was not finished. When Postgres gives a warning during `backup`, you see it, and the backup is made.

| Setting | What it is |
| --- | --- |
| `BACKUP_FOLDER` | The full path of a folder outside of this repository. Only your user can open the files. A folder that other people can change is refused |
| `DATABASE_CONTAINER` | The container with the database. For a Postgres server without a container, leave it out and set `DATABASE_URL` or `DATABASE_URL_FILE` |

- **A backup holds the text of emails, and it is not encrypted.** Keep it on an encrypted disk.
- **It also holds emails that were deleted since,** by a person or because they were old, until you delete the backup. The tool never deletes a backup. Decide for how long you keep them.
- **Never keep the token key beside a backup.** Whoever has both can read the Gmail of everybody who signed in.
- A database in a folder, without a server, has no such command. Stop the page and copy the folder.

**What this does not have:** Claude is not connected here, so only the word rules check the emails. One computer runs everything, so the page is away while that computer is.

## Prepare replies

Claude reads one question at a time, looks in the project files and saves one draft. There are two ways to start it.

**1. With the agent command.** It needs the key in `.env`, and **every run costs money**.

```bash
vp run agent
vp run agent --project "Solar A" --limit 2
```

| Option | What it does |
| --- | --- |
| `--limit 2` | Prepares at most 2 questions. Without it: 5 |
| `--project "Solar A"` | Only this project |
| `--request p01-1` | Only the questions in this email: the first email of thread p01. `vp run cases` shows the threads |
| `--again` | Also replaces drafts that exist |
| `--model NAME` | Uses another Claude model. Without it: `claude-haiku-5-5` |

**The agent does not look at what you cleared,** although the choices are in the same database. Without `--project` or `--request` it may prepare, and charge you for, questions that you have already cleared. The page does not show those drafts.

**2. With the MCP server, in Claude Code or Claude Desktop.** It needs no key here, and your use counts on your own Claude account. In both examples, replace `/PATH/TO/REPOSITORY` with the full path of this repository.

Claude Code, in a terminal:

```bash
claude mcp add open-requests -- node /PATH/TO/REPOSITORY/apps/mcp/src/mcpCommand.ts
```

This registers it for the folder you are in. Add `--scope user` before `open-requests` to have it everywhere.

**With a Postgres server,** the registration needs `DATABASE_URL` too, because the MCP server does not read the `.env` file. Without it, the drafts go into `data/database/` and the page does not show them. Claude keeps this address with its password in its own settings.

```bash
claude mcp add open-requests -e "DATABASE_URL=postgres://..." -- node /PATH/TO/REPOSITORY/apps/mcp/src/mcpCommand.ts
```

Claude Desktop: open Settings, Developer, Edit Config, add this and restart Claude Desktop. If the file already has `mcpServers`, add only the `open-requests` part. Replace `/PATH/TO/NODE` with the answer of `which node`. With a Postgres server, also add `"env": { "DATABASE_URL": "postgres://..." }` after `args`.

```json
{
  "mcpServers": {
    "open-requests": {
      "command": "/PATH/TO/NODE",
      "args": ["/PATH/TO/REPOSITORY/apps/mcp/src/mcpCommand.ts"]
    }
  }
}
```

Then ask, for example: "List the open requests of Solar A and prepare a draft for each."

**After both ways,** reload the page to see the drafts.

| The tools can | The tools cannot |
| --- | --- |
| List open questions and read their emails | Send, change or delete an email |
| Search the files of the same project | Read files of another project |
| Save one draft for each question | Mark a question as answered |
| | Know what you cleared on the page. Name the project or the question that you want |

Fixed rules check each draft before it is saved: the receiver is known, each quote is really in its source, and each number and address comes from the emails or a quoted source. The answer goes to the person who asked. It goes to somebody else only when the person who asked names that person in their own email. Then the person who asked is in copy, and the page shows the copy and the quoted words above the message. When somebody else must give the missing input, two more rules apply. The person who asked gets no date and no promise such as "before your meeting", because nobody knows when the answer comes. And nobody is called "our client" or "our colleague" who is not one. Every message must be in the language that its receiver wrote last, or in a language that the receiver or the person who asked names. The rule says nothing when a text is too short to tell, or when the receiver's email also has words in the language of the message, such as an English notice at the end. The rules cannot prove that an answer is right. **Read every draft before you send it.**

The agent command gives Claude only these tools. Claude Code and Claude Desktop may have other tools, for example for email or the internet. This project does not limit those.

The drafts are in the database. A new draft replaces the old one for the same question. Two programs may save at the same time, for example the agent and Claude Code: one waits for the other, and no draft is lost. The old file `data/drafts/drafts.json` is only read by `vp run import-files`.

If the page says that some saved drafts are not shown, they belong to questions that its finder does not list. Start the page and the agent with the same `--finder`.

## Connect another mailbox later

Gmail is connected already: see [Your own Gmail](#your-own-gmail). For another mailbox, or for projects and prepared replies with real emails, first finish everything in the next section. Then:

1. Write another `Mailbox`, as in `apps/server/src/personMailbox.ts`, which makes one for each person who is signed in. It needs a name, the list of projects, their files and contacts, the role of each outside person, the current time and `readThreads`, which returns threads in the format of `packages/core/src/mail.ts`. Give it read-only access to the mailbox.

   A role is an address with one of the words in `packages/core/src/roles.ts`, such as client, bank or outside partner. `packages/cases/src/projectRoles.ts` is an example. Everybody with an address of the firm is a colleague without an entry. For an address without a role, Claude is told "not known" and may use only the name.
2. Give it a name in `packages/core/src/mailboxChoice.ts` and open it in `openMailbox` in `packages/mailbox/src/mailbox.ts` and in `apps/server/src/startPage.ts`. `apps/cli/src/agentCommand.ts` still uses the invented emails.
3. Mark who belongs to the firm: the owner of the mailbox has `isOwn: true`, and `markColleagues` in `packages/core/src/colleagues.ts` marks everybody with an address of the firm. Everyone else counts as outside.
4. Bodies must be plain text. `packages/core/src/htmlText.ts` turns HTML into text, and `packages/core/src/quotedEmails.ts` removes repeated emails.

5. Decide what happens when a client asks again. Claude normally lists a repeated question once, from the first email, so it stays cleared even when a newer email repeats it. The word rules list it again.

Prepared answers only know the invented emails. For any other email they report "could not be checked".

## Before real email is used

- [ ] The firm's IT and data protection contacts have approved it in writing.
- [x] Claude passes the blind test in the plan: at least 95% of open questions caught, under 20% false alarms. Repeat it with a new hidden set after every change to the instructions or the model, and after a change to the answer check that could hide more questions.
- [ ] Client emails are processed in the EU, under a contract that covers personal data. The direct Claude API used here is only for invented emails, so leave out the setting `FINDER` until this is done.
- [ ] The same is agreed for the drafts: `vp run agent` sends whole emails and project files to Claude, and so does the MCP server through Claude Code or Claude Desktop.
- [ ] The agent passes its test in [its plan](docs/plans/2026-12-27-open-requests-agent.md). Repeat it after every change to its instructions or model.
- [ ] It is agreed who may see the list and the drafts, and how long emails, results, drafts and saved choices are kept. `KEEP_EMAILS_DAYS` fits to that. It deletes only emails and results. Nothing deletes the choices, the address and the sealed permission of a person who stopped signing in: see [Delete everything](#delete-everything).
- [ ] The disk of every computer with `data/` is encrypted, and so is the disk of the Postgres server. This tool only seals the Gmail permissions. Emails, addresses, drafts, choices and results are readable text in `data/database` or on the server. The folder `data/mail` of an earlier version is deleted.
- [ ] Backups of `data/` and of the server are encrypted too, and the same people may open them. `vp run backup` does not encrypt: the disk with `BACKUP_FOLDER` must be.
- [ ] It is agreed for how long backups are kept, and somebody deletes the old ones. A backup still holds the emails that people deleted.
- [ ] A backup was made and `vp run backup-check` said that it can be restored.
- [ ] `TOKEN_KEY` is kept apart from the database and from its backups. For a team this is the file `token-key`, and only the person who runs the tool can open its folder. Whoever has the database and the key can read the Gmail of everybody who signed in.
- [ ] Google has verified the project, or the firm runs it as an internal app of its own Google Workspace. In Testing, only the test users can sign in, and the permission ends after 7 days.
- [ ] It is known who can read the database. In `data/database` it is your user account and the administrators of the computer. On a server it is everybody who can open that database. While the page runs, every user of the same computer can open it. With `--mailbox gmail` it asks for a sign-in, but at an address with `http` this does not protect you from other users of the same computer: a program of theirs can receive the cookie of your session and read your list with it. So nobody else uses the computer, or the page has an address with `https`, as in [Run it for a team](#run-it-for-a-team). Without `--mailbox gmail` there is no sign-in, and the page shows only invented emails.
- [ ] For a team, somebody watches `/readyz` and has read [When something goes wrong](docs/operations.md). Whoever may use Docker on that computer can read all emails, so it is known who that is.
- [ ] The folder of the database is not in a shared or synchronized folder, such as a network drive or a cloud folder.
- [ ] No real email, name, address or key is in this repository, in tests or in `apps/cli/results/`. `vp run score` and `vp run agent-score` write texts to `apps/cli/results/`, so never use them with real email.
- [ ] The setting `FIRM_DOMAIN` is the firm's real email domain. Without it, every colleague counts as outside.
- [ ] A few project managers have compared the list with their own mailboxes, because invented emails cannot show how it does on real ones.

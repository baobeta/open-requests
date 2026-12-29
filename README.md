# Open requests

This tool finds the questions of clients in email that nobody has answered yet. It shows the longest wait first. It can also prepare a reply, and it shows the lines in the emails and project files that the reply is based on. It is a prototype, and the demo uses invented people and invented emails only.

## Try it in two minutes

You need Node 24 and [Vite+](https://viteplus.dev/guide/), which gives you the `vp` command. In the root of the repository, run:

```bash
vp install
vp run start
```

Open http://127.0.0.1:4310. It is free and needs no account and no key. Press Control and C in the terminal to stop.

## The most useful commands

| Command | What it does | Cost |
| --- | --- | --- |
| `vp run start` | Shows the page with invented emails and prepared answers | Free |
| `vp run start --finder claude-haiku-5-5` | Lets Claude find the questions in the invented emails | **Paid** |
| `vp run agent` | Lets Claude prepare replies to the questions that have waited longest, at most five | **Paid** |
| `vp run sign-in-trial` | Shows the sign-in with an invented Google, at port 4312 | Free |
| `vp run start --mailbox gmail` | Reads your own Gmail. [Set it up first](docs/gmail.md) | Free with the normal settings |
| `vp run trial-up` | Starts everything that a team needs, with invented data. Needs Docker. `vp run trial-down` removes it | Free |
| `vp run verify` | Checks the code and runs all tests | Free |

The paid commands need an `ANTHROPIC_API_KEY` in a `.env` file. The full list is in [Set up and commands](docs/commands.md).

## Architecture and flow

**Who decides and who does.** An arrow means that something in one group uses something in the other. The core decides and has no side effects, and it uses none of the other groups. The page (`web`) uses only the core, and asks the server over HTTP. [The arrows between single packages](docs/how-it-works.md#the-main-ways-through-the-packages) are in the guide. `apps/operations` is left out.

```mermaid
flowchart TB
  subgraph Programs["Programs (apps/)"]
    web["web<br/>the page (Vue)"]
    server["server<br/>page, data, sign-in"]
    worker["worker<br/>background checks"]
    cli["cli<br/>terminal commands"]
    mcp["mcp<br/>MCP server"]
  end

  subgraph Shell["Shell: does things (packages/)"]
    sync["sync<br/>check mailboxes"]
    gmail["gmail<br/>sign-in, read threads"]
    mailbox["mailbox<br/>find questions"]
    agent["agent<br/>prepare replies"]
    store["store<br/>save and load"]
  end

  subgraph Core["Core: only decides (packages/)"]
    core["core<br/>rules, page state, texts"]
    cases["cases<br/>invented emails"]
  end

  subgraph Outside["Outside systems"]
    G[("Gmail")]
    C[("Claude")]
    DB[("Database")]
  end

  Programs --> Shell
  Programs --> Core
  Shell --> Core
  Shell --> Outside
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

**Running it for a team.** Claude can check the threads, but the files in `deploy/` do not connect it yet. There, only the free word rules check them. The details are in [Run it for a team](docs/operations.md).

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

## What is in which folder

| Folder | Job |
| --- | --- |
| `packages/core/` | Decides: rules, scoring, what the page shows. No side effects |
| `packages/cases/` | The invented emails and their known answers |
| `packages/store/` | Keeps everything in the database |
| `packages/gmail/` | Signs people in at Google and reads their threads |
| `packages/mailbox/` | Finds the questions: prepared answers, word rules or Claude |
| `packages/sync/` | Checks the mailboxes in the background |
| `packages/agent/` | Prepares the replies |
| `apps/web/` | The page, in Vue |
| `apps/server/` | Serves the page and its data, and signs people in |
| `apps/worker/` | Runs the background checks as its own program |
| `apps/cli/` | The commands of the terminal |
| `apps/mcp/` | The MCP server, for Claude Code and Claude Desktop |
| `apps/operations/` | The commands that need Docker: trial, checks and backups |
| `deploy/` | The settings of Docker Compose and Caddy for a team |
| `tooling/code-rules/` | The test that checks the [code rules](CLAUDE.md) |

## What it cannot do and what was never tested

- **It cannot send email.** It only reads. A person copies each reply and sends it.
- **It reads only Gmail.** There is no Outlook.
- **For real emails it has no projects and no prepared replies yet.** Both work only with the invented emails.
- **It was never used with the real Google or with real client emails.** All tests of the sign-in and of the background checks used an invented Google.
- **The real Claude was tried only in the first phases, with invented emails.** The sign-in, the background checks and the spending limits were never tried with it. Their costs were never compared with a real bill.
- **A conversation can leave the list too early in two cases.** In the first, its last email with the Gmail label is older than 30 days, and a newer email in it has no label. In the second, more than 200 conversations have the label: only the 200 newest stay.
- **It never ran in a cloud, with a real domain or with a Linux computer as the host.** Safari and Firefox were not tried.
- **Emails in the database and in backups are not encrypted.** Go through [the checklist](docs/before-real-email.md) before you use real emails.
- **It has no licence.** You can read the code, but you have no permission to use it in your own work.

## Guides

**To use it**

- [Set up and commands](docs/commands.md): the database, updates and every command with its cost
- [The page](docs/the-page.md): what each part and button does, and the shortcuts
- [Your own Gmail](docs/gmail.md): the steps at Google, all settings, the background checks, and how to delete everything
- [Prepare replies](docs/replies-and-agent.md): the agent, the MCP server and the rules for each draft
- [Before real email is used](docs/before-real-email.md): the checklist

**To run it or change it**

- [Run it for a team](docs/operations.md): Docker, backups, updates, and what to do when something goes wrong
- [Log, health and limits](docs/log-and-health.md): what the log holds, the health addresses, and how the programs stop
- [How it works](docs/how-it-works.md): the steps, the packages, and how to connect another mailbox
- [The database code](packages/store/README.md): how to change a table

**Why it is built like this**

- [Which problem to solve first](docs/interview-answer.md): the choice of this problem, the costs and the test results
- [Problem analysis](docs/problem-analysis.md) and [research details](docs/research-details.md): the longer reasons and the sources
- [Design context](docs/design-context.md): who uses the page and how it should look
- [The plans](docs/plans): one for each phase, with results and open points. Start with [the prototype and its tests](docs/plans/2026-12-27-open-requests-prototype.md)

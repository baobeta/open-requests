# How it works

1. The mailbox hands over threads in one fixed format.
2. A finder lists the questions in each thread: prepared answers, word rules or Claude.
3. Fixed rules check that each quote is really in an email from outside the firm, find the project and count the days.
4. The server gives the list to the page. It makes the list of the invented emails once, when it starts, and the list of a signed-in person from the database each time the page asks. It reads the saved drafts again each time the page loads. Without `LISTEN_ADDRESS` it only answers on this computer. Without a sign-in, the only thing that the page can change is the mark of a listed question, such as "answered". With a sign-in, the emails are fetched in the background, and the page can also ask for new emails, sign out and delete the data of the person who is signed in.

| Folder | Job |
| --- | --- |
| `packages/core/` | Decides: rules, scoring, what the page shows and what each click changes. No side effects |
| `packages/cases/` | The invented emails, project files, contacts and roles, and their known answers. No side effects |
| `packages/store/` | Keeps emails, results, drafts, marks, people, sessions and the sealed Gmail permissions in the database. How to change a table: [its README](../packages/store/README.md) |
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

The code rules are in [CLAUDE.md](../CLAUDE.md), and `tooling/code-rules` checks three of them: no comments in TypeScript, Vue files and styles, a core without side effects, and no email text shown as HTML.

## The main ways through the packages

An arrow means "uses". Only the main ways are drawn. Left out: `server`, `worker`, `cli`, `mcp` and `agent` also use `store`, `server` and `worker` also use `gmail`, and `mcp` also uses `mailbox`. `apps/operations` uses only `core` and `store`.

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

## Connect another mailbox later

Gmail is connected already: see [Your own Gmail](gmail.md). For another mailbox, or for projects and prepared replies with real emails, first finish everything in [Before real email is used](before-real-email.md). Then:

1. Write another `Mailbox`, as in `apps/server/src/personMailbox.ts`, which makes one for each person who is signed in. It needs a name, the list of projects, their files and contacts, the role of each outside person, the current time and `readThreads`, which returns threads in the format of `packages/core/src/mail.ts`. Give it read-only access to the mailbox.

   A role is an address with one of the words in `packages/core/src/roles.ts`, such as client, bank or outside partner. `packages/cases/src/projectRoles.ts` is an example. Everybody with an address of the firm is a colleague without an entry. For an address without a role, Claude is told "not known" and may use only the name.
2. Give it a name in `packages/core/src/mailboxChoice.ts` and open it in `openMailbox` in `packages/mailbox/src/mailbox.ts` and in `apps/server/src/startPage.ts`. `apps/cli/src/agentCommand.ts` still uses the invented emails.
3. Mark who belongs to the firm: the owner of the mailbox has `isOwn: true`, and `markColleagues` in `packages/core/src/colleagues.ts` marks everybody with an address of the firm. Everyone else counts as outside.
4. Bodies must be plain text. `packages/core/src/htmlText.ts` turns HTML into text, and `packages/core/src/quotedEmails.ts` removes repeated emails.

5. Decide what happens when a client asks again. Claude normally lists a repeated question once, from the first email, so it stays cleared even when a newer email repeats it. The word rules list it again.

Prepared answers only know the invented emails. For any other email they report "could not be checked".

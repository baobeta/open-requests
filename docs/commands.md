# Set up and commands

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

**If you used this tool before it had a database,** run `vp run import-files` once. It copies your old drafts into the database. Emails that an earlier version fetched are not used any more: see [Your own Gmail](gmail.md).

## Commands

Run them in the root of the repository. Options follow the name of the command, without `--` in between.

| Command | What it does | Cost |
| --- | --- | --- |
| `vp run start` | Builds the page and shows it with prepared answers | Free |
| `vp run start --finder rules` | Shows the page with the word rules | Free |
| `vp run start --finder claude-haiku-5-5` | Shows the page with a Claude model. Checks only threads that are new or changed since the last check | **Paid** |
| `vp run start --mailbox gmail` | Shows the page with a sign-in. Each person sees their own Gmail, checked with the word rules. See [Your own Gmail](gmail.md) | Free, unless you set `FINDER` and its limits. With `--finder rules` it is always free |
| `vp run worker` | Checks the emails of everybody who signed in, in the background. Needed only with a Postgres server: see [Checking in the background](gmail.md#checking-in-the-background) | Free |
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
| `vp run trial-up` | Starts everything a team needs in containers, with an invented Google and invented secrets: https://localhost:8443. Uses the ports 8443 and 8090 of this computer. Needs Docker. See [Run it for a team](operations.md) | Free |
| `vp run trial-check` | Goes through the running trial like a person: signs in, marks, waits for a new email, deletes, stops and starts. Takes up to 8 minutes | Free |
| `vp run trial-down` | Removes the trial with its database, images and secrets | Free |
| `vp run backup` | Writes a compressed backup of the Postgres database into `BACKUP_FOLDER`. Needs Docker | Free |
| `vp run backup-check` | Restores the newest backup into a temporary database, compares its checksum and the number of rows, and says how old it is. Needs Docker | Free |
| `vp run after-restore` | Ends the sessions that came back with a restored backup. See [When something goes wrong](operations.md#a-backup-must-be-restored). Needs Docker | Free |
| `vp run backup-test` | Tests the commands for backups with a real Postgres server in a container. Needs Docker | Free |
| `vp check --fix` | Formats the files, except Markdown, and applies the safe lint fixes | Free |

A commit hook formats and lints the files you stage. `vp install` sets it up. It does not run the tests, so `vp run verify` stays your job.

`vp run agent` and `vp run agent-score` always cost money. In the other commands, only a finder name that starts with `claude-` does, as an option or in the setting `FINDER`. One run over the first 28 short threads with Claude Haiku 5.5 cost about half a US cent. Reloading the page costs nothing, and neither does a new start: the database keeps each result until the thread or the instructions for Claude change.

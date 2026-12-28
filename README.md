# Open requests

A project manager at a renewable energy consulting firm runs about 20 projects, and some client emails never get a reply. This tool reads the emails, lists every question from outside the firm that nobody has answered yet, and shows who has waited longest.

It is a prototype. **All people and emails in this repository are invented.** It can also read your own Gmail: see [Your own Gmail](#your-own-gmail). It never sends or changes an email.

Why this problem: [docs/interview-answer.md](docs/interview-answer.md). How it is tested: [the plan](docs/plans/2026-12-27-open-requests-prototype.md).

It can also prepare the next step for each question: a reply, a message to the person who has the missing input, or a note that you must decide. See [Prepare replies](#prepare-replies).

## Set up

You need Node 24 and [Vite+](https://viteplus.dev/guide/), which gives you the `vp` command. Run everything in the root of the repository.

```bash
vp install
vp run start
```

Open the address that the terminal prints, normally http://127.0.0.1:4310. Press Control and C in the terminal to stop.

`vp run start` uses prepared answers, so it is free and needs no key. Three threads show a problem on purpose: one unclear question, one with words that are not in the email, and one thread that could not be checked.

**To use Claude,** put `ANTHROPIC_API_KEY=...` in a `.env` file in the root of the repository. Git ignores that file. The key stays in the server and is never sent to the browser.

## Commands

Run them in the root of the repository. Options follow the name of the command, without `--` in between.

| Command | What it does | Cost |
| --- | --- | --- |
| `vp run start` | Builds the page and shows it with prepared answers | Free |
| `vp run start --finder rules` | Shows the page with the word rules | Free |
| `vp run start --finder claude-haiku-5-5` | Shows the page with a Claude model. Checks every thread once at each start | **Paid** |
| `vp run start --mailbox fetched` | Shows the page with your own fetched emails and the word rules. See [Your own Gmail](#your-own-gmail) | Free |
| `vp run start --port 4311` | Uses another port | Free |
| `vp run dev` | Shows the page with hot reload while you change it. Takes the data from a running `vp run start`, normally at port 4310. For another port: `DATA_PORT=4311 vp run dev` | Free |
| `vp run list` | Prints the list in the terminal, found by the word rules. Also with `--mailbox fetched` | Free |
| `vp run gmail-connect` | Signs in to your Gmail once, with read access only | Free |
| `vp run gmail-fetch --label "Clients"` | Fetches the emails with one label from your Gmail to this computer | Free |
| `vp run score` | Compares the word rules with the known answers and saves the result in `apps/cli/results/` | Free |
| `vp run score --finder claude-haiku-5-5` | Does the same with a Claude model. `--runs 3` repeats it, and costs three times as much | **Paid** |
| `vp run agent` | Claude prepares drafts for the five questions that have waited longest and have no draft yet | **Paid** |
| `vp run agent-score` | Tests the agent on 25 invented requests and saves the result in `apps/cli/results/`. `--runs 3` costs three times as much | **Paid** |
| `vp run agent-score --set checked` | Does the same with the 24 requests of the first unseen test (`u` and `v` in `apps/cli/unseen/`). They are known now, so use them to check a change to the agent | **Paid** |
| `vp run agent-score --set unseen` | Does the same with the requests `w` and `x` in `apps/cli/unseen/`, which nobody used while building the agent. Without these files, the command says which one is missing and costs nothing. After a change to the agent because of them, they are no longer unseen | **Paid** |
| `vp run mcp` | Starts the MCP server. Claude Code or Claude Desktop normally does this for you | Free |
| `vp run cases` | Prints the invented emails and their known answers | Free |
| `vp run verify` | Checks format and lint, compiles every package and runs all tests. Run it before every commit | Free |
| `vp check --fix` | Formats the files and applies the safe lint fixes | Free |

A commit hook formats and lints the files you stage. `vp install` sets it up. It does not run the tests, so `vp run verify` stays your job.

`vp run agent` and `vp run agent-score` always cost money. In the other commands, only a finder name that starts with `claude-` does. One run over the first 28 short threads with Claude Haiku 5.5 cost about half a US cent. Reloading the page costs nothing, because the server keeps the result until you stop it.

## The page

1. **On the left** you choose what to see: open questions, questions waiting on someone, cleared questions, and threads that could not be checked. Below are the projects with their open questions. The bottom says where the emails come from and which finder made the list.
2. **In the middle** is the list, with the longest wait first. The coloured sign under a question names the next step: "Reply is ready", "Ask Clara Voss first" or "You decide". The buttons above the list show only one of these. The line above the buttons says how many questions have no draft.
3. **On the right** is the open question: who asked, the prepared next step or a note that nothing is prepared, and the emails with the question highlighted. "Ask first" has two numbered messages: one for the person who has the answer, and one for the person who waits.
4. The buttons at the bottom clear the question: **Mark as answered**, **Waiting on someone** or **Not a question**. When you must ask somebody first, the main button already has the name, such as **Mark as waiting on Clara Voss**. The next question opens by itself. **Undo** stays until you use it, close it or change another question. **Put back** returns an older question to the open list.

On a smaller screen the left side becomes a bar at the top. On a phone the open question covers the list, and **Back to the list** closes it. With the keyboard, Tab goes from part to part, Up and Down move in the list, and Escape closes the question on a phone.

**Copy** puts one message on your clipboard. It sends nothing, and the question stays on the list until you clear it. When somebody else gets a copy, a line above the message says who, and quotes the words that asked for it. "Show the sources" opens the lines that the draft is based on, with the quoted words marked.

"Check this" means that a person must decide: it is unclear if the question was answered, or the quoted words are not in the email.

Your choices are saved only in this browser. They include the text of the question, so clearing the browser data deletes them. If a finder quotes a question with other words after a restart, the question counts as new and appears again.

## How it works

1. The mailbox hands over threads in one fixed format.
2. A finder lists the questions in each thread: prepared answers, word rules or Claude.
3. Fixed rules check that each quote is really in an email from outside the firm, find the project and count the days.
4. The server keeps the list in memory and gives it to the page. It reads the saved drafts again each time the page loads. It only answers on this computer and has nothing that changes data.

| Folder | Job |
| --- | --- |
| `packages/core/` | Decides: rules, scoring, what the page shows and what each click changes. No side effects |
| `packages/cases/` | The invented emails, project files, contacts and roles, and their known answers. No side effects |
| `packages/files/` | Reads and writes the drafts, the fetched emails and the Gmail sign-in in `data/` |
| `packages/gmail/` | Signs in to Google and fetches threads |
| `packages/mailbox/` | Opens a mailbox and checks its threads with a finder: prepared answers, word rules or Claude |
| `packages/agent/` | The agent that prepares replies, and the request tools it uses |
| `apps/web/` | The page, in Vue. `src/components/` only show values and report clicks. `src/composables/` connect the page with the browser |
| `apps/server/` | Serves the page and its data |
| `apps/cli/` | The commands of the terminal, their saved `results/` and the `unseen/` test sets |
| `apps/mcp/` | Starts the MCP server |
| `tooling/code-rules/` | The test that checks the code rules |

The repository is one workspace. pnpm links the packages, and Vite+ runs their tasks. A package is used as `@open-requests/<name>/<file>`, and nothing is built except the page.

The page is built with Vue, Tailwind CSS, Reka UI and VueUse. Its colours, sizes and font are in `apps/web/src/theme.css`. The server is Fastify.

The code rules are in [CLAUDE.md](CLAUDE.md), and `tooling/code-rules` checks three of them: no comments in TypeScript, Vue files and styles, a core without side effects, and no email text shown as HTML.

## Your own Gmail

You can fetch your own emails and see which questions in them are still open. Read [Before real email is used](#before-real-email-is-used) first, and ask your firm before you fetch work emails.

**Set up once.** You need a Google account and the [Google Cloud console](https://console.cloud.google.com/).

1. Create a project: open the menu, IAM & Admin, Create a Project.
2. Enable the Gmail API: open the menu, APIs & Services, Library, search for "Gmail API" and click Enable.
3. Set up the consent screen: open the menu, Google Auth platform, Branding, and click Get started. Enter a name and your email address. Under Audience, choose External.
4. Add yourself as a test user: in Google Auth platform, open Audience. The publishing status must be Testing. Click Add users under Test users and enter the address of your Gmail.
5. Create the client: in Google Auth platform, open Clients, click Create client, choose the application type "Desktop app" and click Create. Copy the client ID and the client secret now, because Google shows the whole secret only once.
6. Put both values into the `.env` file at the top of the repository, next to the Anthropic key:

   ```bash
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   ```

**Then run these commands** in the root of the repository.

```bash
vp run gmail-connect
vp run gmail-fetch --label "Clients"
vp run start --mailbox fetched
```

1. `gmail-connect` prints an address. Open it in a browser on this computer and allow the access. Google warns that it has not verified the app: it is your own app. The command waits for 5 minutes at most.
2. `gmail-fetch` saves threads on this computer. **Fetch one label, not the whole mailbox.** Then private emails and newsletters stay in Gmail, and the list is shorter. In Gmail, give the label to the emails that you want to check, and write its name after `--label`. If the result is 0 threads, check the name.

   | Option | What it does |
   | --- | --- |
   | `--label "Clients"` | Only threads of the last 30 days with this label |
   | `--query "from:client.example newer_than:90d"` | A free query, as in the search box of Gmail. Not together with `--label` |
   | `--limit 100` | At most 100 threads. Without it: 50. The highest is 200 |

   Without `--label` and `--query` it looks in the whole mailbox of the last 30 days. Threads without an email in the last 30 days are not fetched. To go further back with a label, write `--query 'label:"Clients" newer_than:90d'`. Google allows about 50 threads per minute, so the command sometimes waits for a minute. Each run replaces the emails of the run before.
3. `vp run start --mailbox fetched` shows the page with these emails. The page names the label above the number of threads. `vp run list --mailbox fetched` prints the list in the terminal.

**What you should know**

- **It only reads.** The sign-in does not allow this tool to send, change or delete an email.
- **The emails and the sign-in are not encrypted.** They are in `data/mail/` on this computer. Git ignores this folder, and only your user account on the computer can open it. To remove everything, delete the folder and remove the app in [your Google Account](https://myaccount.google.com/linkedapps).
- **The sign-in ends after 7 days,** because the Google project is in Testing. It also ends when you change your Google password. Then run `vp run gmail-connect` again.
- **The word rules are free and stay on this computer,** but they only notice question marks and count every later reply from you as an answer. With `--finder claude-haiku-5-5` the text of all fetched emails is sent to the Claude API, and it costs money. The MCP server with `--mailbox fetched` gives the emails to Claude Code or Claude Desktop.
- **Only your own address counts as inside.** Emails from your colleagues count as coming from outside, so their questions are listed too, and their replies do not close a question.
- **Earlier emails that are repeated in a reply are left out.** This works for English, German, Dutch, French and Spanish mail programs. Text that somebody writes below the start of such a repeated email is lost too.
- **Attachments are not read.** An email without readable text is left out, also when it is your answer. Its question then stays open.
- There are no projects, project files or prepared replies for fetched emails yet. `vp run agent` always works on the invented emails.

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

**The agent does not know what you cleared in the browser,** because your choices are saved only there. Without `--project` or `--request` it may prepare, and charge you for, questions that you have already cleared. The page does not show those drafts.

**2. With the MCP server, in Claude Code or Claude Desktop.** It needs no key here, and your use counts on your own Claude account. In both examples, replace `/PATH/TO/REPOSITORY` with the full path of this repository.

Claude Code, in a terminal:

```bash
claude mcp add open-requests -- node /PATH/TO/REPOSITORY/apps/mcp/src/mcpCommand.ts
```

This registers it for the folder you are in. Add `--scope user` before `open-requests` to have it everywhere.

Claude Desktop: open Settings, Developer, Edit Config, add this and restart Claude Desktop. If the file already has `mcpServers`, add only the `open-requests` part. Replace `/PATH/TO/NODE` with the answer of `which node`.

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
| | Know what you cleared in the browser. Name the project or the question that you want |

Fixed rules check each draft before it is saved: the receiver is known, each quote is really in its source, and each number and address comes from the emails or a quoted source. The answer goes to the person who asked. It goes to somebody else only when the person who asked names that person in their own email. Then the person who asked is in copy, and the page shows the copy and the quoted words above the message. When somebody else must give the missing input, two more rules apply. The person who asked gets no date and no promise such as "before your meeting", because nobody knows when the answer comes. And nobody is called "our client" or "our colleague" who is not one. Every message must be in the language that its receiver wrote last, or in a language that the receiver or the person who asked names. The rule says nothing when a text is too short to tell, or when the receiver's email also has words in the language of the message, such as an English notice at the end. The rules cannot prove that an answer is right. **Read every draft before you send it.**

The agent command gives Claude only these tools. Claude Code and Claude Desktop may have other tools, for example for email or the internet. This project does not limit those.

The drafts are in `data/drafts/drafts.json`, which Git ignores. A new draft replaces the old one for the same question. Delete the file to remove all drafts, or if the page says that the drafts could not be read. Two programs may save at the same time, for example the agent and Claude Code: one waits for the other, and no draft is lost.

If the page says that some saved drafts are not shown, they belong to questions that its finder does not list. Start the page and the agent with the same `--finder`.

## Connect another mailbox later

Gmail is connected already: see [Your own Gmail](#your-own-gmail). For another mailbox, or for projects and prepared replies with real emails, first finish everything in the next section. Then:

1. Write another `Mailbox`, as in `packages/mailbox/src/fetchedMailbox.ts`. It needs a name, the list of projects, their files and contacts, the role of each outside person, the current time and `readThreads`, which returns threads in the format of `packages/core/src/mail.ts`. Give it read-only access to the mailbox.

   A role is an address with one of the words in `packages/core/src/roles.ts`, such as client, bank or outside partner. `packages/cases/src/projectRoles.ts` is an example. Everybody with an address of the firm is a colleague without an entry. For an address without a role, Claude is told "not known" and may use only the name.
2. Give it a name in `packages/core/src/mailboxChoice.ts` and open it in `openMailbox` in `packages/mailbox/src/fetchedMailbox.ts`. `apps/cli/src/agentCommand.ts` still uses the invented emails.
3. Set `FIRM_DOMAIN` in `packages/core/src/mail.ts` to the firm's own domain. Everyone else counts as outside, except the owner of the mailbox when the person has `isOwn: true`.
4. Bodies must be plain text. `packages/core/src/htmlText.ts` turns HTML into text, and `packages/core/src/quotedEmails.ts` removes repeated emails.

5. Decide what happens when a client asks again. Claude normally lists a repeated question once, from the first email, so it stays cleared even when a newer email repeats it. The word rules list it again.

Prepared answers only know the invented emails. For any other email they report "could not be checked".

## Before real email is used

- [ ] The firm's IT and data protection contacts have approved it in writing.
- [x] Claude passes the blind test in the plan: at least 95% of open questions caught, under 20% false alarms. Repeat it with a new hidden set after every change to the instructions or the model, and after a change to the answer check that could hide more questions.
- [ ] Client emails are processed in the EU, under a contract that covers personal data. The direct Claude API used here is only for invented emails.
- [ ] The same is agreed for the drafts: `vp run agent` sends whole emails and project files to Claude, and so does the MCP server through Claude Code or Claude Desktop.
- [ ] The agent passes its test in [its plan](docs/plans/2026-12-27-open-requests-agent.md). Repeat it after every change to its instructions or model.
- [ ] It is agreed who may see the list and the drafts, and how long results, drafts and saved choices are kept. `data/drafts/drafts.json` and the files in `data/mail/` are not encrypted.
- [ ] No real email, name, address or key is in this repository, in tests or in `apps/cli/results/`. `vp run score` and `vp run agent-score` write texts to `apps/cli/results/`, so never use them with real email.
- [ ] `FIRM_DOMAIN` in `packages/core/src/mail.ts` is the firm's real email domain. It is `firm.example` now, so with fetched email every colleague counts as outside.
- [ ] A few project managers have compared the list with their own mailboxes, because invented emails cannot show how it does on real ones.

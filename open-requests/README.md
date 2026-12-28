# Open requests

A project manager at a renewable energy consulting firm runs about 20 projects, and some client emails never get a reply. This tool reads the emails, lists every question from outside the firm that nobody has answered yet, and shows who has waited longest.

It is a prototype. **All people and emails in it are invented.** It never sends or changes an email.

Why this problem: [docs/interview-answer.md](../docs/interview-answer.md). How it is tested: [the plan](../docs/plans/2026-12-27-open-requests-prototype.md).

It can also prepare the next step for each question: a reply, a message to the person who has the missing input, or a note that you must decide. See [Prepare replies](#prepare-replies).

## Set up

You need Node 24 or newer.

```bash
cd open-requests
npm install
npm start
```

Open the address that the terminal prints, normally http://127.0.0.1:4310. Press Control and C in the terminal to stop.

`npm start` uses prepared answers, so it is free and needs no key. Three threads show a problem on purpose: one unclear question, one with words that are not in the email, and one thread that could not be checked.

**To use Claude,** put `ANTHROPIC_API_KEY=...` in a `.env` file at the top of the repository, not in this folder. Git ignores that file. The key stays in the server and is never sent to the browser.

## Commands

Run them inside `open-requests/`.

| Command | What it does | Cost |
| --- | --- | --- |
| `npm start` | Builds the page and shows it with prepared answers | Free |
| `npm start -- --finder rules` | Shows the page with the word rules | Free |
| `npm start -- --finder claude-haiku-5-5` | Shows the page with a Claude model. Checks every thread once at each start | **Paid** |
| `npm start -- --port 4311` | Uses another port | Free |
| `npm run dev` | Shows the page with hot reload while you change it. Takes the data from a running `npm start`, normally at port 4310. For another port: `DATA_PORT=4311 npm run dev` | Free |
| `npm run -s list` | Prints the list in the terminal, found by the word rules | Free |
| `npm run -s score` | Compares the word rules with the known answers and saves the result in `results/` | Free |
| `npm run -s score -- --finder claude-haiku-5-5` | Does the same with a Claude model. `--runs 3` repeats it, and costs three times as much | **Paid** |
| `npm run agent` | Claude prepares drafts for the five questions that have waited longest and have no draft yet | **Paid** |
| `npm run agent-score` | Tests the agent on 25 invented requests and saves the result in `results/`. `-- --runs 3` costs three times as much | **Paid** |
| `npm run -s agent-score -- --set checked` | Does the same with the 24 requests of the first unseen test (`u` and `v` in `unseen/`). They are known now, so use them to check a change to the agent | **Paid** |
| `npm run -s agent-score -- --set unseen` | Does the same with the requests `w` and `x` in `unseen/`, which nobody used while building the agent. Without these files, the command says which one is missing and costs nothing. After a change to the agent because of them, they are no longer unseen | **Paid** |
| `npm run -s mcp` | Starts the MCP server. Claude Code or Claude Desktop normally does this for you | Free |
| `npm run -s cases` | Prints the invented emails and their known answers | Free |
| `npm run typecheck && npm test` | Checks the code. Run it before every commit | Free |

`npm run agent` and `npm run agent-score` always cost money. In the other commands, only a finder name that starts with `claude-` does. One run over the first 28 short threads with Claude Haiku 5.5 cost about half a US cent. Reloading the page costs nothing, because the server keeps the result until you stop it.

## The page

1. **On the left** is the list, with the longest wait first. Each row shows the days waiting, the question, who asked and what is prepared: "Reply ready", "Ask first" or "Nothing prepared". The line under a row is longer when the wait is longer. The buttons above the list show only one of these kinds.
2. **On the right** is the open question: who asked, the email with the question highlighted, and the prepared messages. "Ask first" has two messages: one for the person who has the answer, and one for the person who waits. "Nothing prepared" says why, and you write the reply yourself.
3. **Copy message** puts one message on your clipboard. It sends nothing. You send it from your own mail and then mark the question: **Mark as replied**, **Mark as asked**, **No reply needed** or **Not a question**.
4. A marked question stays in its place as one line with **Undo** until your next change. The next question opens by itself.

After the first mark, the top of the page also offers the lists "Waiting on someone" and "Cleared". **Put back** returns a question from there to the open list. With several projects, the list at the top right shows one project. The bottom of the page says where the emails come from and which finder made the list.

On a phone the open question covers the list, and **Back to the list** closes it.

"Facts taken from" names the sources of a prepared message. Click it to see the lines it is based on, with the quoted words marked. "Show the whole conversation" opens all emails of the thread.

"Check this" means that a person must decide: it is unclear if the question was answered, or the quoted words are not in the email.

Your choices are saved only in this browser. They include the text of the question, so clearing the browser data deletes them. If a finder quotes a question with other words after a restart, the question counts as new and appears again.

## How it works

1. The mailbox hands over threads in one fixed format.
2. A finder lists the questions in each thread: prepared answers, word rules or Claude.
3. Fixed rules check that each quote is really in an email from outside the firm, find the project and count the days.
4. The server keeps the list in memory and gives it to the page. It reads the saved drafts again each time the page loads. It only answers on this computer and has nothing that changes data.

| Folder | Job |
| --- | --- |
| `src/core/` | Decides: rules, scoring, what the page shows and what each click changes. No side effects |
| `src/cases/` | The invented emails, project files, contacts and roles, and their known answers |
| `src/shell/` | Does: commands, calls to Claude, the page server, the MCP server, the drafts file |
| `src/shell/page/components/` | The parts of the page, in Vue. They only show values and report clicks |
| `src/shell/page/composables/` | Connects the page with the browser: loading, saving, copying, screen size and focus |

The page is built with Vue, Tailwind CSS, Reka UI and VueUse. Its colours, sizes and font are in `src/shell/page/theme.css`. The server is Fastify.

The code rules are in [CLAUDE.md](../CLAUDE.md), and `src/codeRules.test.ts` checks three of them: no comments in TypeScript, Vue files and styles, a core without side effects, and no email text shown as HTML.

## Prepare replies

Claude reads one question at a time, looks in the project files and saves one draft. There are two ways to start it.

**1. With the agent command.** It needs the key in `.env`, and **every run costs money**.

```bash
npm run agent
npm run agent -- --project "Solar A" --limit 2
```

| Option | What it does |
| --- | --- |
| `--limit 2` | Prepares at most 2 questions. Without it: 5 |
| `--project "Solar A"` | Only this project |
| `--request p01-1` | Only the questions in this email: the first email of thread p01. `npm run -s cases` shows the threads |
| `--again` | Also replaces drafts that exist |
| `--model NAME` | Uses another Claude model. Without it: `claude-haiku-5-5` |

**The agent does not know what you cleared in the browser,** because your choices are saved only there. Without `--project` or `--request` it may prepare, and charge you for, questions that you have already cleared. The page does not show those drafts.

**2. With the MCP server, in Claude Code or Claude Desktop.** It needs no key here, and your use counts on your own Claude account. In both examples, replace `/PATH/TO/REPOSITORY` with the full path of this repository.

Claude Code, in a terminal:

```bash
claude mcp add open-requests -- node /PATH/TO/REPOSITORY/open-requests/src/shell/mcpCommand.ts
```

This registers it for the folder you are in. Add `--scope user` before `open-requests` to have it everywhere.

Claude Desktop: open Settings, Developer, Edit Config, add this and restart Claude Desktop. If the file already has `mcpServers`, add only the `open-requests` part. Replace `/PATH/TO/NODE` with the answer of `which node`.

```json
{
  "mcpServers": {
    "open-requests": {
      "command": "/PATH/TO/NODE",
      "args": ["/PATH/TO/REPOSITORY/open-requests/src/shell/mcpCommand.ts"]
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

The drafts are in `drafts/drafts.json`, which Git ignores. A new draft replaces the old one for the same question. Delete the file to remove all drafts, or if the page says that the drafts could not be read. Two programs may save at the same time, for example the agent and Claude Code: one waits for the other, and no draft is lost.

If the page says that some saved drafts are not shown, they belong to questions that its finder does not list. Start the page and the agent with the same `--finder`.

## Connect a real mailbox later

First finish everything in the next section. Then:

1. In `src/shell/mailbox.ts`, write a second `Mailbox` next to `inventedMailbox`. It needs a name, the list of projects, their files and contacts, the role of each outside person, the current time and `readThreads`, which returns threads in the format of `src/core/mail.ts`. Give it read-only access to the mailbox.

   A role is an address with one of the words in `src/core/roles.ts`, such as client, bank or outside partner. `src/cases/projectRoles.ts` is an example. Everybody with an address of the firm is a colleague without an entry. For an address without a role, Claude is told "not known" and may use only the name.
2. Use it in `startCommand.ts`, `agentCommand.ts` and `mcpCommand.ts` in `src/shell/`.
3. Set `FIRM_DOMAIN` in `src/core/mail.ts` to the firm's own domain. Everyone else counts as outside.
4. Bodies must be plain text. Turn HTML emails into text before they reach the core.

5. Decide what happens when a client asks again. Claude normally lists a repeated question once, from the first email, so it stays cleared even when a newer email repeats it. The word rules list it again.

Prepared answers only know the invented emails. For any other email they report "could not be checked".

## Before real email is used

- [ ] The firm's IT and data protection contacts have approved it in writing.
- [x] Claude passes the blind test in the plan: at least 95% of open questions caught, under 20% false alarms. Repeat it with a new hidden set after every change to the instructions or the model, and after a change to the answer check that could hide more questions.
- [ ] Client emails are processed in the EU, under a contract that covers personal data. The direct Claude API used here is only for invented emails.
- [ ] The same is agreed for the drafts: `npm run agent` sends whole emails and project files to Claude, and so does the MCP server through Claude Code or Claude Desktop.
- [ ] The agent passes its test in [its plan](../docs/plans/2026-12-27-open-requests-agent.md). Repeat it after every change to its instructions or model.
- [ ] It is agreed who may see the list and the drafts, and how long results, drafts and saved choices are kept. `drafts/drafts.json` is not encrypted.
- [ ] No real email, name, address or key is in this repository, in tests or in `results/`. `npm run score` and `npm run agent-score` write texts to `results/`, so never use them with real email.
- [ ] A few project managers have compared the list with their own mailboxes, because invented emails cannot show how it does on real ones.

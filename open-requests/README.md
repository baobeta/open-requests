# Open requests

A project manager at a renewable energy consulting firm runs about 20 projects, and some client emails never get a reply. This tool reads the emails, lists every question from outside the firm that nobody has answered yet, and shows who has waited longest.

It is a prototype. **All people and emails in it are invented.** It never sends or changes an email.

Why this problem: [docs/interview-answer.md](../docs/interview-answer.md). How it is tested: [the plan](../docs/plans/2026-12-27-open-requests-prototype.md).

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
| `npm run -s list` | Prints the list in the terminal, found by the word rules | Free |
| `npm run -s score` | Compares the word rules with the known answers and saves the result in `results/` | Free |
| `npm run -s score -- --finder claude-haiku-5-5` | Does the same with a Claude model. `--runs 3` repeats it, and costs three times as much | **Paid** |
| `npm run -s cases` | Prints the invented emails and their known answers | Free |
| `npm run typecheck && npm test` | Checks the code. Run it before every commit | Free |

Only a finder name that starts with `claude-` costs money. One run over the first 28 short threads with Claude Haiku 5.5 cost about half a US cent. Reloading the page costs nothing, because the server keeps the result until you stop it.

## The page

1. The top says how many people wait for you and how long. It also names the finder, so you always know where the list comes from.
2. Each line under a question shows how long it has waited. All lines end at today. The project with the longest open wait comes first, and projects keep their place until you reload the page.
3. Select a question to read its whole thread, with the question highlighted.
4. Choose **Answered**, **Waiting on someone** or **Not a question**. The next question opens by itself. **Undo** takes back the last step, and **Put back** under "Cleared" returns any older one.

"Check this" means that a person must decide: it is unclear if the question was answered, or the quoted words are not in the email. Threads that failed are listed under "Could not be checked".

Your choices are saved only in this browser. They include the text of the question, so clearing the browser data deletes them. If a finder quotes a question with other words after a restart, the question counts as new and appears again.

## How it works

1. The mailbox hands over threads in one fixed format.
2. A finder lists the questions in each thread: prepared answers, word rules or Claude.
3. Fixed rules check that each quote is really in an email from outside the firm, find the project and count the days.
4. The server keeps the list in memory and gives it to the page. It only answers on this computer and has nothing that changes data.

| Folder | Job |
| --- | --- |
| `src/core/` | Decides: rules, scoring, what the page shows and what each click changes. No side effects |
| `src/cases/` | The invented emails, their known answers and the prepared answers |
| `src/shell/` | Does: commands, calls to Claude, the server |
| `src/shell/page/` | Shows the page and saves your choices |

The code rules are in [CLAUDE.md](../CLAUDE.md), and `src/codeRules.test.ts` checks two of them: no comments in TypeScript and styles, and a core without side effects.

## Connect a real mailbox later

First finish everything in the next section. Then:

1. In `src/shell/mailbox.ts`, write a second `Mailbox` next to `inventedMailbox`. It needs a name, the list of projects, the current time and `readThreads`, which returns threads in the format of `src/core/mail.ts`. Give it read-only access to the mailbox.
2. Use it in `src/shell/startCommand.ts`.
3. Set `FIRM_DOMAIN` in `src/core/mail.ts` to the firm's own domain. Everyone else counts as outside.
4. Bodies must be plain text. Turn HTML emails into text before they reach the core.

5. Decide what happens when a client asks again. Claude normally lists a repeated question once, from the first email, so it stays cleared even when a newer email repeats it. The word rules list it again.

Prepared answers only know the invented emails. For any other email they report "could not be checked".

## Before real email is used

- [ ] The firm's IT and data protection contacts have approved it in writing.
- [x] Claude passes the blind test in the plan: at least 95% of open questions caught, under 20% false alarms. Repeat it with a new hidden set after every change to the instructions or the model, and after a change to the answer check that could hide more questions.
- [ ] Client emails are processed in the EU, under a contract that covers personal data. The direct Claude API used here is only for invented emails.
- [ ] It is agreed who may see the list, and how long results and saved choices are kept.
- [ ] No real email, name, address or key is in this repository, in tests or in `results/`. `npm run score` writes quotes to `results/`, so never use it with real email.
- [ ] A few project managers have compared the list with their own mailboxes, because invented emails cannot show how it does on real ones.

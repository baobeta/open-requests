# Open Requests Prototype Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Prove on invented ("stub") emails that AI can find every client question that still needs a reply, before anyone connects a real mailbox.

**Architecture:** A mail source hands over email threads in one fixed format. A finder (word rules or Claude) lists the questions, fixed rules check each quoted sentence, and a scoring command compares the result with known answers. Only the mail source changes when Outlook replaces the stub emails later.

**Tech Stack:** TypeScript 7 run directly by Node 24 (no build step), Vitest 5, Anthropic SDK 1.25 with structured outputs, Zod 4.

---

## Read this first

**The problem.** A project manager at a renewable energy consulting firm runs about 20 projects, and some client emails never get a reply. The tool lists every question from outside the firm that is still unanswered. Background: [interview-answer.md](../interview-answer.md).

**Words used here**

| Word | Meaning |
| --- | --- |
| Outside | Anyone whose address is not at `firm.example`: clients, grid companies, authorities |
| Open | Nobody at the firm has given the answer. "I will check" does not close a question |
| Listed | On the list the project manager sees. "Unclear" questions are listed too |
| Practice set | Invented threads used while improving the tool |
| Blind set | Invented threads used only for the final score |

**The gate.** This prototype passes only when, on the blind set:

- at least 95% of open questions are caught
- under 20% of the list is false alarms
- no question is missed in copied or buried mail
- every thread could be checked

Half as many answered questions as open ones are in each set. Without them, a finder that ignores every reply could pass.

**Rules for the whole plan**

- Use @superpowers:test-driven-development. Watch each test fail before writing the code.
- Run every command inside `open-requests/` unless a step says otherwise.
- Never put real emails, names or addresses in this repository. Invented addresses end in `.example`.
- Follow the code rules in [CLAUDE.md](../../CLAUDE.md): functional core, imperative shell, no comments.
- Stage files by name. Do not use `git add .`.
- **Steps marked PAID call the Claude API and cost money. Ask the user before each one.**

**Not in this plan:** the Outlook connector, due dates and sending anything.

**Choices already made**

| Choice | Reason |
| --- | --- |
| Start with `claude-haiku-5-5` | The project's own design says to try a small model first. `--finder` accepts any other model ID for comparison |
| No automatic fallback to another model | A score must measure the model it names. A refused thread is reported as "not checked" |
| Results the rules cannot confirm are marked, not removed | An invented "answered" must not hide a real question |
| Claude's own API is fine here | All emails are invented. Real client email needs a service that processes data in the EU |

---

### Tasks 1 to 9: done on 27 December 2026

The code was restructured after this plan was written, so the original steps are no longer shown. Read the code instead.

| Part | Core (decides) | Shell (does) |
| --- | --- | --- |
| Emails and cases | `core/mail.ts`, `core/case.ts`, `cases/` | `shell/caseSets.ts`, `shell/casesCommand.ts` |
| Checking quotes | `core/questions.ts` | |
| Finders | `core/wordRules.ts`, `core/claudePrompt.ts` | `shell/finders.ts`, `shell/checkThreads.ts` |
| Scoring | `core/score.ts` | `shell/scoreCommand.ts` |
| List | `core/list.ts`, `core/report.ts` | `shell/listCommand.ts` |

**First results on the 28 practice threads:** word rules caught 9 of 22 open questions. Claude Haiku 5.5 caught 22 of 22 with no false alarms, in two separate runs. Only the second one is saved in `results/`.

---

### Result: the gate passed on 27 December 2026

All tests use invented emails and Claude Haiku 5.5, three runs each.

| Hidden set | Open questions caught | False alarms | Gate |
| --- | --- | --- | --- |
| First, 80 threads | 69, 68 and 69 of 70 | 0 | Failed 2 of 3 runs |
| Second, 108 threads, after the first fix | 92 of 92 in every run | 1, 1 and 2 of about 93 listed | Passed 3 of 3 runs |
| Third, 52 threads whose replies repeat older mail, after the second fix | 31 of 31 in every run | 0 | Passed 3 of 3 runs |

- **Why the first failed:** Claude found every question but called two of them answered, because a reply looked related.
- **The first fix:** Claude must quote the words that answer a question, and the core checks that they are in a later email.
- **The second fix:** the final review showed that a reply often repeats the client's question below it, so the question could prove its own answer. No reply in the first two hidden sets did this. Now a proof counts for nothing when it is the question itself, or four or more words in a row from older mail. Without that proof the question stays on the list. This proves that the words exist, not that they answer the question.
- **Word rules for comparison:** 23 of 92 on the second set, 3 of 31 on the third.
- **The third fix came after the third hidden test:** a client's reminder, or a part of the question, proves nothing either. It can only keep more questions on the list. One run on every set afterwards caught all 248 open questions, with 3 false alarms, all in the second set.
- **What this does not prove:** AI models wrote and checked the emails, and none is real. Test on real emails with names removed before trusting the tool.
- The first hidden set is now practice data (`--set earlier`). The other two (`--set blind` and `--set repeated`) are used too, so the next change to the instructions, the model or the answer check needs a new hidden set.

Tasks 10 and 11 below describe how this was done.

### Task 10: Improve the AI on the practice set (PAID)

**Files:**
- Modify: `SYSTEM_PROMPT` in `open-requests/src/core/claudePrompt.ts` and `THINKING_EFFORT` in `open-requests/src/shell/finders.ts`, nothing else
- Modify: `open-requests/src/cases/practice.ts` (only if the user corrects an expected answer)

**Step 1: STOP. Ask the user to approve the cost**

One run was 28 short requests and cost about half a US cent. At the Haiku 5.5 price on 27 December 2026 ($0.10 per million tokens in, $0.50 out), expect well under $0.10 a run. Step 3 prints the real token count. Agree a limit of $1 for this whole task.

**Step 2: Make sure the computer is signed in**

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

The user runs this themselves. Never ask them to paste a key into the chat.

**Step 3: Score the AI**

Run: `npm run -s score -- --finder claude-haiku-5-5`
Expected: a score, the misses, the false alarms and a `Tokens:` line. `Not checked` lines mean a technical problem, such as a sign-in error. Fix those before judging the score.

**Step 4: Read every miss and every false alarm**

Decide for each one: is the prompt unclear, or is the expected answer wrong? If the expected answer is wrong, ask the user before changing it, and score again.

**Step 5: Change one thing, then score again**

- Improve the general rule in `SYSTEM_PROMPT`. Never copy a sentence from the practice emails into it, because that only teaches the answers.
- Or change `THINKING_EFFORT` from `medium` to `high`.
- Stop after 5 rounds.

If Haiku still fails after 5 rounds, ask the user before trying `--finder claude-sonnet-5-6`. It costs 20 times as much per token.

**Step 6: Confirm that the result is stable**

Run: `npm run -s score -- --finder claude-haiku-5-5 --runs 3`
Expected: `Gate: PASSED` three times. AI answers vary, so one good run is not enough.

**Step 7: Commit**

```bash
npm test
git add src/core/claudePrompt.ts src/cases/practice.ts results
git commit -m "feat(open-requests): tune the AI finder on practice emails"
```

If the gate still fails, commit the results anyway, tell the user, and do not start Task 11.

---

### Task 11: Run the blind test (PAID)

The practice score is too kind, because the prompt was improved on those emails. The blind set shows how the tool does on emails it has never seen.

**Files:**
- Modify: `open-requests/src/cases/blind.ts`
- Modify: `open-requests/src/cases/cases.test.ts`

**Step 1: Write the failing test**

In `src/cases/cases.test.ts`, run the shared checks on the blind set too, and add checks for at least 60 open questions, at least 15 threads with nothing open, at least 5 threads of each kind, and no question copied from the practice set.

**Step 2: Run the test to see it fail**

Run: `npx vitest run src/cases/cases.test.ts`
Expected: FAIL with `expected 0 to be greater than or equal to 60`

**Step 3: Let someone else write the blind set**

Whoever improved the prompt must not write these emails or read them before the final run. Use a fresh subagent, and give it only this text and the file `src/core/case.ts`:

> Write `open-requests/src/cases/blind.ts`. It exports `blindCases: Case[]`, built with `makeCase` and `inventedPeople` from `../core/case.ts`. These are invented emails to a renewable energy consulting firm from clients, grid companies and authorities, with the questions that are still open.
>
> What to write:
>
> - At least 60 open questions in total, and at least 5 threads of each kind in `KINDS`. That list says what each kind means. If a thread with an open question fits several kinds, use "copied" or "buried".
> - At least one answered question for every two open ones, and at least 15 threads with nothing open.
> - IDs are `b001`, `b002` and so on, in mixed order of kind.
> - Vary the length, tone, topic, project and sender. Include some long threads, some reminders, and some messy emails with signatures or typing mistakes. "german" cases may also be in other EU languages.
>
> What to expect as the answer:
>
> - A question is anything an outside sender wants the firm to answer, send, confirm, decide or do, with or without a question mark. A question meant only for someone else outside the firm does not count.
> - List every such question in each thread, including the answered ones.
> - A question is "answered" only when a later email from the firm gives the answer or sends the item. "I will check" leaves it open.
> - When an unanswered question is asked again in a later email, list it once, from the first email that asked it.
> - Write each request so that one sentence states it completely. `quote` is that whole sentence, copied exactly.
>
> Do not read `practice.ts`, `claudePrompt.ts` or anything in `results/`. Finish when `npx vitest run src/cases/cases.test.ts` passes. Report only the number of cases, not their content.

**Step 4: Run the test to see it pass**

Run: `npx vitest run src/cases/cases.test.ts`
Expected: PASS

**Step 5: STOP. Ask the user to check the blind answers and approve the cost**

Ask the user to run `npm run -s cases -- blind` in their own terminal and to report only wrong answers. Do not run it yourself, because then you would have read the blind emails. Send corrections to the subagent that wrote the set, then repeat step 4.

Three Haiku runs should cost well under $0.50. Ask the user to approve that too.

**Step 6: Commit the blind set before scoring it**

```bash
git add src/cases/blind.ts src/cases/cases.test.ts
git commit -m "test(open-requests): add blind emails for the final score"
```

This proves that the emails were fixed before the result was known.

**Step 7: Run the final score once**

Use the model chosen in Task 10:

```bash
npm run -s score -- --set blind
npm run -s score -- --set blind --finder claude-haiku-5-5 --runs 3
```

Expected: the word rules fail. The AI prints `Gate: PASSED` three times, or the reasons it failed. The output shows the blind emails it got wrong, so from now on this set is no longer blind.

**Step 8: Commit the result, whatever it is**

```bash
git add results
git commit -m "test(open-requests): record the blind test result"
```

**Step 9: Decide with the user**

| Result | Next step |
| --- | --- |
| Passed three times | Plan the next part: the page, corrections and "waiting on" |
| Failed | Do not improve the prompt on these emails and score them again. Move them to the practice set, go back to Task 10, and write a new blind set |
| Failed twice with new blind sets | Stop building. Test a ready-made tool instead |

**Report it honestly.** With 60 questions, catching 57 is 95%, but the true rate could be as low as about 86%. A good tool can also fail by bad luck, so show the user the misses, not only the verdict. Invented emails cannot show how the tool does on real ones.

---

### Phase B: more stub emails
Grow the practice set from 28 to about 60 threads. Keep the kinds in KINDS. Cover what real mailboxes contain:
reminders, a question taken back ("never mind, found it"), a reply from a colleague, an answer to the wrong question,
an answer with only an attachment, out-of-office replies, newsletters, forwarded mail, a new topic in an old thread,
bullet lists of questions, five or more questions in one email, typing mistakes, long signatures, quoted older mail,
a question in the subject line only, two clients in one thread, mail between colleagues only,
two projects in one email, no project name, German, French, Spanish, Polish and Dutch,
and texts that try to command automatic tools.
Every thread states what it tests. An agent that did not write them labels them again without seeing the answers.
Every disagreement is settled by the rules in the plan, not by majority.
Then the blind set from Task 11 steps 1 to 4 and 6, written by a separate agent. Nobody who edits the prompt or the finder reads it.

### Phase C: the web page
Reader: a project manager with about 20 projects, opening this in the morning and between calls.
One job: see who is waiting for an answer, read the question in its email, and clear it.

Flow
1. Open the page. See how many people are waiting and the longest wait. No sign-in, no setup.
2. The list is grouped by project, longest wait first. Each row: who asked, their exact question, days waiting.
3. Select a row. The whole thread opens beside it (below it on a phone) with the question highlighted in the email.
4. Clear it with one action: "Answered", "Waiting on someone" (type who; it stays visible in its own group), or "Not a question". Every action can be undone. The next row is selected automatically.
5. "Check this" items say why a person must look. Threads that could not be checked are shown, never hidden.
6. Filter by project. Choices survive a reload. A clear message when nothing is left.

States to build and test: loading, server not reachable, empty, all done, not checked, check this, long names, long questions, 1 and 60 items.

Honesty: the page says which finder made the list. Finders: "Word rules" (free), "Prepared answers" (the expected answers of the stub emails, for trying the page) and Claude (paid, off unless started with a model name). Prepared answers must never look like an AI result.

Technical
- Same package. Vite, React, strict TypeScript. A small Node server on 127.0.0.1 only, because the Claude key must never reach the browser.
- One command, `npm start`, builds and serves the page. The server returns the list through the existing buildList and MailSource.
- Email text is always shown as text, never as HTML.
- Marks are saved in the browser. The server stores nothing.

Look
- The wait is the main visual: one quiet line per question whose length is the days waiting, all ending at the same "today" edge.
- The question is marked in the email like a highlighter pen. This is the only strong colour on the page.
- Ground #F3F6F8, ink #17272F, lines #D3DCE2, action blue #1F5FA8, highlighter #F7D54A, long wait #A3243B.
- Schibsted Grotesk from the package, not from the internet. Sentence case. No cards, no badges, no capitals for labels.
- Works at 390, 768 and 1440 pixels wide, by keyboard, with visible focus, 4.5:1 contrast and reduced motion.

### Phase D: self-review in a real browser
Start the server, walk through the whole flow, take screenshots at three widths, check console errors and keyboard use,
fix what is wrong, and repeat until a fresh reviewer finds nothing important.

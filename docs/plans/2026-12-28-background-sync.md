# Phase 5: Emails are checked in the background

**Goal:** a signed-in person opens the page and the list is already up to date. Nobody has to click "Check for new email", and one large mailbox does not hold up the others.

**In one paragraph:** every fetch becomes a job in a table of the database. A worker takes due jobs, reads only what changed at Gmail since the last time, saves it and plans the next job. The page shows when the mailbox was last checked and whether a check failed.

**Not in this phase:** Gmail push messages (they need Cloud Pub/Sub and a public address), a second queue system, any real Google call, any paid AI run.

## What was read and tried

| Fact | Source |
| --- | --- |
| `update job … where job_id = (select … for update skip locked limit 1) returning …` hands each due job to exactly one taker. 8 takers, 2 due jobs: 2 won. | Tried on the folder database and on Postgres 17 |
| `users.history.list` with `startHistoryId` returns what changed. It costs 2 units, returns at most 500 records per page, and takes a label **id**, not a name. | Gmail guide "Synchronizing clients" |
| A history id that is too old answers HTTP 404. Then a full fetch is needed. History is kept "typically at least a week". | Same guide |
| Limit: 6,000 units per minute per person. A full thread costs 120, a list page 10. | Gmail "Usage limits" |
| Retry on 429, on 403 `rateLimitExceeded` / `userRateLimitExceeded` and on 5xx, with growing pauses, starting at 1 second or more, never forever. | Gmail "Resolve errors" |
| Google recommends no interval for polling. | Not found in any page read |

## Decisions

| Question | Decision | Why |
| --- | --- | --- |
| Which queue? | A table `job` in the same database. | No new system to run. Tried on both databases. A job and its result are saved in one transaction. |
| Where does the worker run? | The loop lives in a package `packages/sync`. With `DATABASE_URL` it runs as its own program `apps/worker` (`vp run worker`). With the folder database it runs inside the server. | The folder database can be opened by one program only. |
| How often? | Every 15 minutes per person (`CHECK_EVERY_MINUTES`, 5 to 1440). | No recommendation from Google. 15 minutes fits "an answer is late after days", and costs 2 units when nothing changed. |
| For whom? | Only people with a working permission who opened the page in the last 14 days. | Email of somebody who stopped using the tool is not read any more. |
| What is read? | The changes since the saved history id. A full fetch on the first time, on 404, after a label change, and at least every 7 days. | The full fetch also repairs anything the changes missed. |
| Threads that lost the label | They are removed from the list. | Today they stay, which the README names as a gap. |
| Retries | 5 tries with pauses of 1, 2, 4, 8 and 16 minutes. A problem of the kind `sign-in`, `firm`, `client` or `disabled` is not tried again. | Google's guide. Trying again cannot fix a withdrawn permission. |
| Limit per person | One job per person at a time (unique key). The worker runs 2 jobs at once, 5 threads at once per job. | 5 threads cost 600 of the 6,000 units per minute. |
| "Check for new email" in the page | Puts the person's job at the front. The 5-minute rule stays. | One path for every fetch. The running state is in the database, so it survives a restart. |
| A worker that dies in the middle | A job is locked for 10 minutes. After that another taker may have it. | No job is lost and none hangs forever. |
| Cost limit for a paid finder | A table `spending` per person and day, and a pure rule `mayCheckWithAi`. The way `gmail` keeps the free finder `rules` unless `FINDER` and `AI_LIMIT_PER_PERSON_AND_DAY` are both set. Tested against a fake finder only. | The rule exists and is proven, and no email text leaves the computer by default. |

## Tables

- `job`: `job_id`, `person_id` (unique among jobs that are not done), `kind` (`check-mailbox`), `due_at`, `locked_until`, `tries`, `last_problem`, `is_asked_by_person`.
- `gmail_connection` gets `history_id`, `label_id`, `full_fetch_at`.
- `spending`: `person_id`, `day`, `finder`, `input_tokens`, `output_tokens`, `cents`.
- A person who is deleted loses the jobs and the spending in the same transaction.

## Tasks

Each task starts with a failing test. `vp run verify` passes before every commit.

1. **Rules of a job (core, pure).** `planNextTry(tries, problem, now)`, `planNextCheck(settings, lastOpenedAt, now)`, `chooseKindOfFetch(connection, settings, now)` returning `full` or `changes`. Table tests with plain values.
2. **Reading changes (core, pure).** `readHistoryPage(answer)` gives the changed thread ids, the removed ones and the next history id. Unknown forms become a failure value.
3. **The job table (store).** `planJob`, `takeDueJob(now)`, `finishJob`, `failJob`. Tests on the folder database in `verify`, and the race of 8 takers in `store-check`.
4. **Gmail changes (gmail).** `readChanges(gmail, wish, waiting)` next to `readGmail`, with label id lookup, 404 as `too-old`, and a thread that answers 404 left out. The fake Google learns history and labels.
5. **One check (sync).** `checkMailbox(person)`: read, ask the core, save threads, removed threads, history id and last fetch in one transaction. A delete during the check writes nothing.
6. **The loop (sync).** `runWorker({ store, now, pause, signal })` takes jobs until told to stop, finishes the running job at shutdown, and logs only ids and kinds of problems.
7. **`apps/worker` and the server.** `vp run worker`. The server starts the loop itself with the folder database. `POST /api/fetch` plans a job. `personFetches.ts` loses its memory state.
8. **Spending (core, store).** `mayCheckWithAi`, `addSpending`, the two settings, and a fake finder with a price.
9. **The page.** "Checked 4 minutes ago" in the top bar, "Checking now", and a quiet note with "Try again" when the last check failed. The menu entry stays. Checked in the browser at 1440, 1024 and 500.
10. **The trial.** `vp run sign-in-trial` runs the loop with a 1-minute interval. The fake Google gets a button "A new email arrives" so the whole path can be watched.
11. **README, reviews, results.** Security review, code review with deliberate changes, my own browser check, results in this plan.

## Risks

| Risk | Answer |
| --- | --- |
| The same job runs twice after a slow check | Saving checks that the job is still locked by this taker. If not, nothing is saved. |
| History misses a change | The full fetch every 7 days repairs it. |
| Many people at the same minute | Each first job gets a random offset inside the interval. The offset comes in as an argument. |
| A person signs in again during a check | The check uses the token it read at the start. A refused token ends the job without a retry. |
| Background reading surprises people | The sign-in screen and the menu say that emails are checked every 15 minutes, and "Delete my emails and sign out" stops it. |

## Results (29 December 2026)

A new email reached the open page without a click. In the trial with a 1-minute interval this took 49 seconds, the open question stayed selected, and the new one was in the list. All of this was tested with the invented Google. No real Google call and no paid run was made.

| Check | Result |
| --- | --- |
| `vp run verify` | 5,701 tests pass after the fix round. Before it: 5,601. Before this phase's second half: 5,487 |
| `vp run store-check` with a real Postgres | 110 tests pass after the fix round. Before it: 104. Before this phase's second half: 92 |
| Page in Chrome, the builder | Sign-in screen at 1440 and 390, the list at 1440, 1024 and 390, the menu at 1024 and 390, the note about a failed check at 1440 and 390. The builder did not see the menu at 1440 |
| Page in Chrome, the coordinator | The menu at 1440 on 29 December. It is fine |
| Page in Chrome after the fix round | Sign-in screen, list, menu and the note about new questions at 1440, 1024 and 500, the notes at the bottom also at 768. The menu text after the checks stopped was not seen, only tested |

**What differs from the plan**

- **The 14 days count from the last sign-in,** not from the last time the page was open.
- **Every check also asks for the list of threads,** not only for the changes. A thread that lost the label is then never missed. A check without news costs 12 units instead of 2. The column `label_id` was not needed any more and is removed.
- **The list is not checked by the worker.** The worker fetches and saves the emails. The questions are found when the page asks for the list.
- **"Checked 4 minutes ago" stands beside the title of the list and in the menu,** not in the top bar.
- **The open page asks once a minute,** and only while somebody uses it. After 5 minutes without use it stops, so a session can still end.
- **Signing out does not stop the checks.** Deleting does, and so do 14 days without a sign-in. The page says so before the sign-in.

**Decisions about money**

- Claude checks real emails only with `FINDER`, `AI_LIMIT_PER_PERSON_AND_DAY` and `AI_LIMIT_PER_DAY` together. `--finder rules` turns it off for one start. A model without a known price is refused at the start.
- The cost of each check is saved as soon as Claude has answered. When it cannot be saved, nothing more is checked in that run.
- The requests of one person take turns, so the list, the replies and the choices never pay for the same conversation twice.

**What the fix round changed**

Two independent reviews and a check in the browser found nothing critical or high. S is the security review, C the code review, U the check in the browser.

| Finding | What is different now |
| --- | --- |
| C-M1 | `--finder rules` wins over the setting `FINDER` |
| C-M2 | An answer of Claude that cost money but cannot be used is kept, and is not paid again on the same day |
| S-M1 | One limit per day for everybody together, `AI_LIMIT_PER_DAY`. It belongs to no person, so a deletion does not start it again |
| S-M2 | A call that breaks off counts with the highest possible price, and is not repeated by itself |
| S-L2 | The text of an error of the finder reaches neither the page nor the log |
| C-M3 | The page says so when nobody checks the emails. A stopped check is asked again for the person who waits |
| C-M4, C-L4 | Tests for who checks the emails and for starting and stopping the real programs, each with a time limit |
| S-L1 | A check stops within a few seconds when its job is gone, for example after a deletion |
| S-L3, C-L2 | The 5 minutes also count after a change of the label. The question every 2 seconds stops when nobody uses the page |
| S-L5 | A planned check that is late by one interval waits no longer than an asked one |
| C-L5 | Two decisions moved from the shell to the core |
| S-L6, C-L1 | The sign-in screen and the menu say that fetched emails stay stored. The menu says why the checks have stopped and what to do |
| C-L3 | Control and C stops the programs after 10 seconds at the latest |
| Small | Migration 0005 removes `label_id`. A wrong limit or a wrong model name is refused at the start |
| U1 | Days, today and yesterday are those of the person who looks. A date without a time stays as it is |
| U2 | A note above the list counts new questions, and "Show" opens them one by one. A new list does not move the list or the focus any more |
| U3 | "Checked just now. The next check can start in 5 minutes" instead of "You can check again in 5 minutes" |
| U4 | The notes at the bottom wrap |
| U5 | The line about the browser above is corrected |
| S-L4 | Accepted, and said in the README: each deletion with a new sign-in costs a full fetch |

**Open on purpose**

- **A first fetch that takes longer than 8 minutes never ends.** It starts again from the beginning each time.
- **A worker that is killed** leaves "Checking now" on the page for up to 10 minutes.
- **The limits for Claude can be passed** by the cost of up to 5 conversations of a person that are checked at the same moment.
- **A late result can replace a newer one** of the same conversation.
- **A broken call counts as expensive also when it cost nothing,** for example with a wrong key. With an expensive model, one or two such errors can use up the day.
- **After 10 seconds, stopping the program can cut off a running call of Claude.** Its cost is then not counted.
- **After a long break, a person who clicks waits** behind the late checks of the others.
- **Real Google.** Its list may be a little behind its changes, and only a real mailbox can show that. The invented Google does not know the limit of 30 days.
- **Prices are written in the code** and must be compared with the current ones before Claude is used for real emails.

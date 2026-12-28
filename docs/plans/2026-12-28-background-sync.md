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
| `vp run verify` | 5,601 tests pass. Before this phase's second half: 5,487 |
| `vp run store-check` with a real Postgres | 104 tests pass. Before: 92 |
| Page in Chrome at 1440, 1024 and 390 | Sign-in screen at 1440 and 390, list and menu at all three, the note about a failed check at 1440 and 390 |

**What differs from the plan**

- **The 14 days count from the last sign-in,** not from the last time the page was open.
- **Every check also asks for the list of threads,** not only for the changes. A thread that lost the label is then never missed. A check without news costs 12 units instead of 2. The column `label_id` is not needed any more and stays empty.
- **The list is not checked by the worker.** The worker fetches and saves the emails. The questions are found when the page asks for the list.
- **"Checked 4 minutes ago" stands beside the title of the list and in the menu,** not in the top bar.
- **The open page asks once a minute,** and only while somebody uses it. After 5 minutes without use it stops, so a session can still end.
- **Signing out does not stop the checks.** Deleting does, and so do 14 days without a sign-in. The page says so before the sign-in.

**Decisions about money**

- Claude checks real emails only with `FINDER` and `AI_LIMIT_PER_PERSON_AND_DAY` together. A model without a known price is refused at the start.
- The cost of each check is saved as soon as Claude has answered. When it cannot be saved, nothing more is checked in that run.
- The requests of one person take turns, so the list, the replies and the choices never pay for the same conversation twice.

**Still open**

- **Real Google.** Its list may be a little behind its changes, and only a real mailbox can show that. The invented Google does not know the limit of 30 days.
- **A first fetch that takes longer than 8 minutes never ends.** It starts again from the beginning each time.
- **A worker that is killed** leaves "Checking now" on the page for up to 10 minutes.
- **A problem that only the firm or Google can solve** stops the checks, but the menu still says that emails are checked every 15 minutes. The note above the list names the problem.
- **The limit for Claude can be passed** by the cost of up to 5 conversations that are checked at the same moment. Deleting everything and signing in again starts the day at zero.
- **Prices are written in the code** and must be compared with the current ones before Claude is used for real emails.

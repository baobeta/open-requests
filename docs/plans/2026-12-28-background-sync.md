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
- The highest possible price is counted before each check and corrected when Claude has answered: see [Second fix round](#second-fix-round).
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
- **A late result can replace a newer one** of the same conversation.
- **After 10 seconds, stopping the program can cut off a running call of Claude.** The highest possible price then stays counted.
- **After a long break, a person who clicks waits** behind the late checks of the others.
- **Real Google.** Its list may be a little behind its changes, and only a real mailbox can show that. The invented Google does not know the limit of 30 days.
- **Prices are written in the code** and must be compared with the current ones before Claude is used for real emails.

## Second fix round

Two independent re-reviews of the first fix round found 12 more items, none critical or high. All are done.

| Finding | What is different now |
| --- | --- |
| N1 | The highest possible price is reserved before Claude is asked. One statement adds it and checks the limit, for everybody and for the person in one transaction, so many callers at once cannot pass a limit. After the call the real price replaces it. A conversation above 80,000 bytes is not sent |
| N2, C2-N1 | One pure function, `decideAfterFailedCall`, decides what a failed call costs. No request sent, or refused with a status: the reservation is given back. Outcome not known: it stays. The answers 400 and 413 belong to the conversation and are stored for the day. All other refusals belong to the service: the rest of this load is not sent, and the page says that Claude could not be reached |
| N3 | With a Claude model in `FINDER`, the programs do not start without `ANTHROPIC_API_KEY` (or `ANTHROPIC_AUTH_TOKEN`). A login saved on the computer does not count |
| N4 | `ANTHROPIC_LOG` is refused at the start, and the library gets the fixed level "off" |
| I1 | The menu does not promise checks when nobody checks the emails |
| I2 | The size of a conversation is counted in bytes, with 2,000 tokens added for what Claude adds itself |
| C2-N2 | Only the finder with a limit sends nothing twice. `score`, `list` and `start --finder claude-...` try again as the library does it |
| C2-N3 | A failure that comes late never replaces a good answer to the same emails |
| C2-N4 | Tests for the client without retries, and for the time that decides whether a paid failure still counts |
| C2-N5 | During the first fetch the page goes on asking without a movement of the mouse |
| C2-N6 | An unknown time zone of the browser becomes UTC |
| Safety | No test and no test program can find a login of Claude on this computer |

**Measured with a real Postgres and an invented Claude** (5,782 tests pass in `verify`, 119 in `store-check`). The values after "Before" are those of the reviewers, measured with their own invented emails.

| Case | Result |
| --- | --- |
| 1,000 reservations of 0.7 cents at once, 2 programs, 5 people, limit 100 cents | 142 reserved, 858 refused, highest sum 99.4 |
| The same test with checking and adding in two statements, limit 15 cents | The sum reached 22.4, and the test failed as it should |
| One load with 200 long emails, Haiku, limit 50 cents | Highest sum 49.6, spent 49.0. Before: 1,810 |
| 5 people at once, Haiku, limit 100 cents for everybody | Highest sum 99.5, spent 99.0. Before: 260 |
| 5 people in 2 programs, Sonnet, the same limit | Highest sum 99.5, spent 80.0. Before: 520 |
| 67 conversations, Claude not reachable | 0 cents with each model. Before: 53.6, 82.4 and 164.8 |

**Decided differently from the brief**

- **A conversation waits before it is called too expensive.** When the price does not fit only because other conversations of the same load are running, it waits for their real price. Without this, an expensive model would check one conversation and report the others as "limit reached".
- **A price that can never fit** has its own words, because "tomorrow" would be wrong.
- **No migration was needed.** The two tables of the first round are enough.
- **The highest price is not reserved for `score`, `list` and `start --finder claude-...`.** They read the invented emails, which are all short.

**Open on purpose**

- **When two people or two programs check at the same moment,** one can read "limit reached" although some of the reserved money becomes free seconds later. Opening the page again helps.
- **One conversation that always gets an answer like 500** stops each load at the same place, so the conversations after it are not checked.
- **A connection that is never answered** (a firewall that drops everything) looks the same as a call that broke off, so its highest price stays counted.
- **When the correction cannot be saved,** the highest price stays counted for that day.

**Never checked against the real Claude**

- **That a refused request is not billed.** This is an assumption. It was not compared with a real bill.
- **That 2,000 tokens are enough** for what Claude adds to a request, for example for the fixed form of the answer.
- **That one token is never less than one byte.** The highest price depends on it.
- **The prices.** They are written in the code and were not compared with a bill.

## Third fix round

An independent review of the second fix round found that the booked sum never passed a limit in any attack. It also found two medium and six low items. All are done.

| Finding | What is different now |
| --- | --- |
| M1 | The core knows the two starts of the message that Anthropic sends when the spending limit of the account is reached. It stops the load, stores nothing and names the reason. The message itself reaches neither the log nor the browser |
| M1, without a text | `judgeRefusals` blames a conversation for the answer 400 or 413 only when Claude answered a later one of the same load. Otherwise nothing is stored |
| M2, stored | A call with an unknown outcome has its own sign, `isOutcomeUnknown`. It is stored for the same emails and the same day, with its own words on the page |
| M2, time | The finder with a limit reads the answer as a stream. A call ends after 60 seconds of silence and after 3 minutes in any case |
| L1 | The server knows which reservations are open. When only they take the place in the limit, the page says "Other conversations are being checked right now" instead of "tomorrow" |
| L2 | The answers 408 and 504, the type `timeout_error`, the time limits of this tool and an error in the middle of a stream keep the reservation and stop the load |
| L3 | Only whole numbers of tokens from zero up, in a finished answer, change the booking. A real price above the reserved one is counted and written into the log |
| L4 | One flag, `needsClaude`. With `--finder rules` the page asks for no key and no limits, like the worker |
| L5 | After a deletion during a call, the store answers `person-is-gone`, and the log says that the sum for everybody has the real price |
| L6 | Tests for a missing number of tokens, for the day of the correction and for every price of every model. Each was seen to fail with the wrong change |
| Small | The tests of the agent cannot find a login of Claude either |

**Measured with an invented Claude**

| Case | Result |
| --- | --- |
| One conversation without an answer, Sonnet, limit 50 cents, two lists and one load of replies | 1 request, 16.9 cents counted. Before: 43.7 |
| A call that is never answered | Ends after 60.0 seconds, and the next load takes 6 milliseconds. Before: about 302 seconds |
| 60 conversations when the spending limit at Anthropic is reached | 5 requests, nothing stored. After the limit was raised, the next load checked all 60. Before: 0 |
| 60 conversations that are all refused with other words | 60 requests, nothing stored |

**Decided differently from the brief**

- **A refusal needs a later answer,** not only any answer of the same load. So a service that ends in the middle of a load blames no conversation either.
- **Our own time limits also stop the load,** not only those that the server reports. Otherwise a person waits once for each group of five conversations.
- **The answer is read without the check of the library.** With it, a cut answer would be an error, and its numbers of tokens would be lost.
- **`score`, `list` and `start --finder claude-...` are unchanged.** They still read the answer in one piece and try again as the library does it.
- **The worker needed no change for L4.** It already read only its own settings. Its test now also has a Claude model without a key and limits.

**Open on purpose**

- **A conversation that is refused and has no answered one after it** is sent again at every visit. This costs nothing, if refused requests are really free.
- **Open reservations are known only inside one program.** With two page programs on one database, a person can still read "tomorrow" because of the other program. Nothing is stored for the day in that case, so opening the page again helps.
- **A long answer that needs more than 3 minutes** is paid, not used, and tried again on the next day.
- **Another 5xx answer, such as 500 or 502, is still booked as free.**
- **If Anthropic changes the words of its spending limit,** the page no longer names the reason, but no conversation is blamed.

**Never checked against the real Claude**

- **That a refused request is not billed.**
- **How fast real answers are,** and that a sign of life comes at least every 60 seconds while Claude thinks.
- **That 2,000 extra tokens are enough** for what Claude adds to a request.
- **The two messages about the spending limit.** They come from the brief, not from a real answer.

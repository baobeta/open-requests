# Log, health and limits

## The log

The page and the worker write their log to the standard output, one line of JSON for each event. What a person at the terminal should read, such as the address to open, goes to the standard error, so `> page.log` behind the command keeps the two apart.

| `event` | When | What the line holds |
| --- | --- | --- |
| `request` | Once for each request to the page | `method`, `route`, `status`, `durationInMilliseconds` and `requestId`. The route is the pattern, such as `/api/list`, and never the address that was asked for. The status is `null` when the browser left before the answer |
| `report` | When something could not be done | `text` says what, with a code such as `ECONNREFUSED`, and never with the message of a library. During a request the line has the same `requestId` as the line of the request |

Every line also has a `level` and a `time`. **No line holds an address, a name, a subject, a text of an email, a cookie, a token or the part of an address after the question mark.** Everything that is written goes through one rule in `packages/core/src/logEntry.ts`, which lets only these parts pass. Tests send marked words in every part of a request, and through failures of the database and of Google, and look for them in every line.

## Is it healthy?

A program that watches the page can ask two addresses. They need no session and answer under any name of the computer. They tell nothing about who uses the tool.

| Address | Answer |
| --- | --- |
| `/healthz` | `200` while the page runs, also without a database |
| `/readyz` | `200` when everything works, for example `{"isReady":true,"oldestDueCheckInSeconds":120}`. Otherwise `503` with one of the problems below, for example `{"isReady":false,"problem":"worker"}`, and the log says more |

| `problem` | What it means |
| --- | --- |
| `database` | The database does not answer |
| `migrations` | The database is behind the program. Run `vp run migrate` |
| `worker` | With a Postgres server only: the worker does not run. It writes a sign of life into the database every 30 seconds, and the last one is older than 2 minutes |
| `late-checks` | The oldest check that is due has waited for more than three times `CHECK_EVERY_MINUTES`. The worker runs, but cannot keep up |

`oldestDueCheckInSeconds` says how long the oldest check that is due has waited, or `null` when none is due.

**Watch `/readyz` to call a person, and use `/healthz` to decide whether the page gets visitors.** Without the worker the page still shows the earlier lists.

## Limits for each address

One address can send only so many requests in a minute. Then it gets the answer `429` with the seconds to wait, and other addresses go on.

| Requests | Most in a minute |
| --- | --- |
| Sign-in. One sign-in needs two to four | 60 |
| Changes, such as a mark, "Check for new email" or a deletion | 300 |
| `/readyz` | 120 |
| Requests with a session that the page does not know | 600 |

An office behind one address shares these numbers. To change them, edit `MOST_REQUESTS_PER_MINUTE` in `packages/core/src/localServer.ts`. The page counts in its own memory, so a new start begins at zero.

## How it stops

Control and C, or the signal `SIGTERM`, stops the page and the worker in this order: no new requests, answers that are running are finished for at most 3 seconds, a running check of a mailbox gives its work back, the database closes, and the program ends with 0. When that takes longer than 8 seconds, for example because the database does not answer any more, the program ends with 1. A second signal ends it at once. A check that was cut off starts again after at most 10 minutes.

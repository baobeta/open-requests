# Mailbox check

A small page for one project manager to record past requests, see which answers were late, and count why. It carries out step 1 of the [problem analysis](../docs/problem-analysis.md) and applies its decision rule.

## Use it

```sh
npm install
npm run build
```

Send `dist/index.html` to the project manager. It opens with a double click and needs no installation or server.

- What they type is stored only in their browser. The page is not allowed to contact any server.
- **Save file** makes a backup. It holds the full list, so it should stay with them and must not be committed here.
- **Results** has a text with counts only. That is the part to share.

## Work on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the page with live reload |
| `npm test` | Runs the tests |
| `npm run build` | Type checks, then builds the single file |

The rules are plain functions in `src/domain`, separate from the screens:

| File | Rule |
| --- | --- |
| `judge.ts` | Which first replies and full answers were late |
| `review.ts` | What is still missing or contradictory in a request |
| `results.ts` | Counts, the main cause and the stop rule |

## Why it works this way

**`DateText` empty string.** An empty string means "not filled in yet". It is stored as a string rather than `null` so that every date field can be a plain string and comparisons like `date > checkDate` work without null guards.

**`FIRST_REPLY_CAUSES` excludes D and F.** Causes D (waiting for input) and F (partly answered) cannot explain a late first reply because the person can always acknowledge the request and say when they will follow up, regardless of missing input or incomplete work.

**Dates use UTC midnight.** `toUtcDay` parses each date as `T00:00:00Z` so the day number never shifts when the browser crosses a daylight-saving boundary.

**`workingDaysBetween` starts counting the day after arrival.** The day the request arrives is day 0, so a reply sent the same day counts as 0 working days elapsed.

**Results page hidden until the stop limit is agreed.** The user sets the stop threshold in Set up before seeing any numbers, so the numbers cannot influence where the threshold is placed.

**`measures` ordered harmful-first.** The two harmful measures come before the totals so the most decision-relevant columns are read first in the results table.

**`wilsonLowerBound` uses the 95% Wilson interval.** The lower bound first passes 0.5 at 15 of 20 cases and at 38 of 60 cases, the limits set in `docs/problem-analysis.md`.

**`resultsAsShareableCounts` strips all identifying detail.** The text it produces holds only aggregate numbers, never request titles, project codes or proof text, so it is safe to paste into a shared document.

**`vite-plugin-singlefile` and the Content-Security-Policy.** The build produces one self-contained HTML file so the project manager can open it by double-clicking with no server. The CSP (`connect-src 'none'`) enforces at the browser level that the page never contacts any server, even if future code accidentally tries to.

**`*.mailbox-check.json` in `.gitignore`.** Filled-in check files hold client information and must never be committed to this repository.

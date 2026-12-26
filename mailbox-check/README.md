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

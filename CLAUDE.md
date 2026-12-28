# Rules for all code in this repository

## 1. Functional core, imperative shell

Every file belongs to one side.

| | Core: `packages/core/`, `packages/cases/` | Shell: `apps/` and every other package |
| --- | --- | --- |
| Job | Decide | Do |
| Contains | Rules, scoring, sorting, texts to show, page state changes | Reading mail, calling Claude, files, server, browser, printing |
| Functions | Pure: same input, same output | May have side effects |
| May import | Other core files, `@open-requests/core` and `zod` | Core and any library |

**Core**

- No `async`, `Promise`, `console`, `process`, `fetch`, files, storage or browser access.
- No hidden input. Pass the current time, settings and random values as arguments.
- Never change an argument. Return a new value.
- Return an expected failure as a value, such as `{ outcome: 'failed', reason }`. Do not throw it.

**Shell**

- Follow this order: read, ask the core, act on the answer.
- Make no business decisions. If an `if` depends on a business rule, move it to the core.
- Turn errors from outside into values before they reach the core.
- Never put a real key, name or email in code, tests, logs or the browser.

**Vue pages**

- State changes and everything calculated for display are pure functions in the core.
- Components use `<script setup lang="ts">`. They only show values and report clicks. Loading and saving happen in composables in the shell.
- Use VueUse for browser features and Reka UI for interactive parts. Write your own only when they have none.
- Show email and draft text only as text. `v-html` is forbidden.

## 2. No comments

- Write no comments in code, styles or config files. Names must explain the code.
- If code needs an explanation, rename it or move it into a function with a clear name.
- Name every number and text that carries a rule: `MINIMUM_CAUGHT`, not `0.95`.
- Longer reasons belong in `docs/` or in the commit message.

## 3. Names

- Functions say what they do or return: `buildList`, `scoreCases`.
- Yes-or-no values read like a statement: `isOutside`, `needsPersonToCheck`.
- Use the words of the project: thread, question, open, answered, waiting. No abbreviations.

## 4. Tests

- Write the failing test first.
- Test the core with plain values and no fakes.
- Test the shell with a few fakes, only for outside systems.
- A test name says what the user gets, not how the code works.

## 5. Before every commit

Run `vp run verify` in the root of the repository. It checks format and lint, compiles every package and runs all tests.

`tooling/code-rules` fails when a comment or `v-html` appears, also in `.vue` files, or when the core stops being pure. The `tsconfig.json` of `packages/core` and `packages/cases` also compiles the core without Node and browser types. Fix the code, never the check.

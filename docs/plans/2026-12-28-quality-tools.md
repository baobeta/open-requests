# Phase 2: Quality tools

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Every commit is formatted, linted, type checked and tested by one command, and a commit hook runs the fast part automatically.

**Approach:** Vite+ already ships a formatter (Oxfmt) and a linter (Oxlint). This phase turns both on in the root `vite.config.ts`, formats the repository once in a commit of its own, fixes what the linter finds, and adds both to `vp run verify`. No behaviour of the tool changes.

**Tools:** Vite+ 1.12.0 (`vp fmt`, `vp lint`, `vp check`, `vp staged`, `vp hooks`), pnpm 12, Node 24.11.1.

This phase follows Phase 1 in `2026-12-28-monorepo.md`.

---

## What was tried before this plan

Tried on 2026-12-28 on a scratch copy of `master` at `5aa2093`. Nothing in the repository was changed.

| Question | Answer |
| --- | --- |
| Does the formatter keep today's style? | Yes, with `singleQuote: true`, `semi: false`, `printWidth: 120`. It still changes 124 of 255 files (two of them Markdown, which the final settings leave out), about 3,500 lines added and 1,570 removed. Most of that is long lines in the invented emails of `packages/cases` |
| Does the type-aware linter finish? | Yes, in under one second on 223 files. The hang in the Phase 1 trial came from that trial's setup, not from this repository |
| What does the linter find? | 0 errors and 4 warnings: two `no-misused-spread`, one `await-thenable`, one `no-redundant-type-constituents` |
| Can `vp check` replace `tsc` and `vue-tsc`? | No. With `typeCheck: true` it reports 6 false errors: it cannot resolve `.vue` imports, and it checks test files with the settings of the non-test files. It also missed a mistake planted in a `.vue` file |
| Do all tests pass on the formatted copy? | Yes, all 4,075, after one change to the settings (next row) |
| Do the settings pass the code rules? | Not with glob patterns. `'**/dist/**'` contains the text that starts a comment, and `tooling/code-rules` fails. Folder patterns such as `'dist/'` do the same job and pass |

## Decisions

- **Type checking stays with `tsc` and `vue-tsc`.** The linter gets `typeAware: true` and `typeCheck: false`.
- **Warnings fail the check.** The check runs as `vp check --deny-warnings`, so a warning cannot pile up.
- **No rule is switched off in a source file.** A comment that disables a rule would break the rule "no comments". An exception is written in the `lint` block of the root `vite.config.ts`, for the narrowest file pattern.
- **Markdown, the lockfile and saved test data are not formatted.** Texts in `docs/` and the result files in `apps/cli/results` and `apps/cli/unseen` stay byte for byte as they are. The unseen files have locked checksums.
- **`package.json` files keep their key order.** `sortPackageJson: false`.
- **The commit hook runs only the fast check on staged files.** The full `vp run verify` stays a rule in `CLAUDE.md`, because tests in a hook make every commit slow.
- **No paid AI run and no Google call** is part of this phase.

## Target settings

Root `vite.config.ts`, with the existing `run` block unchanged:

```ts
import { defineConfig } from 'vite-plus'

export default defineConfig({
  fmt: {
    singleQuote: true,
    semi: false,
    printWidth: 120,
    sortPackageJson: false,
    ignorePatterns: ['dist/', 'pnpm-lock.yaml', 'apps/cli/results/', 'apps/cli/unseen/', '*.md'],
  },
  lint: {
    ignorePatterns: ['dist/'],
    options: { typeAware: true, typeCheck: false },
    categories: { correctness: 'error', suspicious: 'error' },
    rules: { 'vite-plus/prefer-vite-plus-imports': 'error' },
  },
  staged: {
    '*': 'vp check --fix --deny-warnings',
  },
  run: {
    tasks: {
      start: {
        command: 'node --env-file-if-exists=.env apps/server/src/startCommand.ts',
        dependsOn: ['@open-requests/web#build'],
        cache: false,
      },
    },
  },
})
```

The line `check: { fmt: false, lint: false }` from Phase 1 goes away.

---

## Task 1: Record the starting point

**Step 1:** Run `git status --short` in the root. Expected: no output.

**Step 2:** Run `vp run verify`. Expected: all tasks pass, 4,075 tests.

**Step 3:** Save the outputs of `vp run cases`, `vp run list` and `vp run list --finder rules` to a scratch folder outside the repository. They are compared again in Task 2 and Task 6.

## Task 2: Format the repository in one commit

**Files:**
- Modify: `vite.config.ts` (add the `fmt` block, remove `fmt: false` from `check`)
- Modify: about 120 source files, by the formatter only

**Step 1:** Add the `fmt` block from "Target settings". Keep `check: { lint: false }` for now.

**Step 2:** Run `vp fmt --check`. Expected: it lists about 120 files and exits with an error.

**Step 3:** Commit the settings alone:

```bash
git add vite.config.ts
git commit -m "build: set the formatter to the style the code already has"
```

**Step 4:** Run `vp fmt`, then `vp fmt --check`. Expected: "All files are correctly formatted".

**Step 5:** Check that only the style changed:

```bash
git diff --stat | tail -1
git diff --name-only | grep -E '\.md$|pnpm-lock|apps/cli/(results|unseen)/'
shasum -a 256 -c <the locked checksum file of the unseen emails>
```

Expected: the second command prints nothing, and every checksum is OK.

**Step 6:** Run `vp run verify`. Expected: all 4,075 tests pass. Compare the three command outputs with Task 1. Expected: identical.

**Step 7:** Commit the formatting alone:

```bash
git add -u
git commit -m "style: format every file once with the Vite+ formatter"
```

**Step 8:** Write the hash of that commit into a new file `.git-blame-ignore-revs` in the root, one hash on one line, and run `git config blame.ignoreRevsFile .git-blame-ignore-revs`. Then `git blame` skips the formatting commit. Commit the file:

```bash
git add .git-blame-ignore-revs
git commit -m "chore: keep the formatting commit out of git blame"
```

## Task 3: Turn the linter on and fix what it finds

**Files:**
- Modify: `vite.config.ts` (add the `lint` block, remove the `check` line)
- Modify: `packages/core/src/clearLanguage.ts:17`, `packages/core/src/passage.ts:25`, `apps/server/src/pageServer.ts:98`, `apps/server/src/pageServer.test.ts:153`

**Step 1:** Add the `lint` block from "Target settings" and remove the `check` line.

**Step 2:** Run `vp check --deny-warnings`. Expected: it fails with the four known warnings. The trial ran with the default rules. Raising `correctness` and `suspicious` to errors was not tried and may add findings. Write the full list down before fixing anything.

**Step 3:** Fix each finding in the code, one commit per rule. For the four known ones:

| Finding | Where | What to do |
| --- | --- | --- |
| `no-misused-spread` | `clearLanguage.ts:17`, `passage.ts:25` | Both split a text into characters with `[...text]`. First write a failing test in the core with a text that holds an emoji and an accented letter, and decide from the test what the function must return. If code points are right, use `Array.from(text)`, which says so by name. If whole characters are needed, use `Intl.Segmenter` |
| `await-thenable` | `pageServer.test.ts:153` | The test passes values that are not promises to `Promise.all`. Find out whether a call is missing its promise or the `Promise.all` is not needed, and fix that |
| `no-redundant-type-constituents` | `pageServer.ts:98` | A union lists a text value next to `string`. Remove the part that has no effect, or narrow `string` to the real values |

**Step 4:** For a finding that is wrong for this project, do not change the code. Add an entry to `lint.overrides` in the root `vite.config.ts` for the narrowest file pattern, and write the reason in the commit message.

**Step 5:** After each fix run `vp run verify`. Expected: all tests pass.

**Step 6:** Run `vp check --deny-warnings`. Expected: no errors and no warnings.

**Step 7:** Prove that the linter reads Vue files. Add an unused variable to the `<script setup>` of `apps/web/src/components/NoteBox.vue`, run `vp check --deny-warnings`, and expect a finding in that file. Remove the variable again. If the linter does not report it, write that into "Results" at the end of this file. `vue-tsc` with `noUnusedLocals` still catches this case.

## Task 4: Make the check part of `vp run verify`

**Files:**
- Modify: root `package.json`
- Modify: `tooling/code-rules/src/codeRules.test.ts`

**Step 1:** Write a failing test in `tooling/code-rules`: the root `vite.config.ts` has a `fmt` block and a `lint` block, and has no `check` block that switches one of them off. This keeps a later change from silently turning the check off.

**Step 2:** After Tasks 2 and 3 the test passes at once, so prove that it can fail: put `check: { lint: false }` back, run the test, expect a failure, and remove the line again.

**Step 3:** Change the `verify` script in the root `package.json`:

```json
"verify": "vp check --deny-warnings && vp run -r --cache typecheck && vp run -r --cache test"
```

**Step 4:** Run `vp run verify` twice. Expected: both pass, and the second run replays the cached tasks.

**Step 5:** Commit:

```bash
git add package.json tooling/code-rules/src/codeRules.test.ts
git commit -m "build: check format and lint in the verify command"
```

## Task 5: Check staged files before each commit

**Files:**
- Modify: `vite.config.ts` (add the `staged` block)
- Create: `.vite-hooks/pre-commit`
- Modify: root `package.json` (add `"prepare": "vp config --no-agent"`)

`--no-agent` matters: without it `vp config` may rewrite `CLAUDE.md`.

**Step 1:** Add the `staged` block from "Target settings".

**Step 2:** Create `.vite-hooks/pre-commit` with one line:

```sh
vp staged
```

**Step 3:** Run `vp hooks enable`, then `vp hooks status`. Expected: the dispatcher is present and `core.hooksPath` points to `.vite-hooks/_`. This changes the local git settings of this clone only.

**Step 4:** Check that `.vite-hooks/_` is ignored by git. If `git status` shows it, add `.vite-hooks/_` to `.gitignore`.

**Step 5:** Prove the hook works. Stage a file with a wrong format and run `git hook run pre-commit`. Expected: the file is formatted and staged again. Then stage a file with a lint error that has no automatic fix. Expected: the hook fails and nothing is committed. Undo both test changes.

**Step 6:** Commit:

```bash
git add vite.config.ts .vite-hooks/pre-commit package.json .gitignore
git commit -m "build: check staged files before each commit"
```

## Task 6: Update the words and prove that nothing changed

**Files:**
- Modify: `README.md`, `CLAUDE.md`, `docs/plans/2026-12-28-monorepo.md`

**Step 1:** In `README.md`, add `vp check --fix` to the command table with the text "Format the files and apply safe lint fixes", and say that a commit hook checks staged files.

**Step 2:** In `CLAUDE.md`, section 5 keeps "Run `vp run verify` in the root of the repository." Add one sentence: "It checks format and lint, compiles every package and runs all tests." Show the user this change before the commit, as in Phase 1.

**Step 3:** In the Phase 1 plan, mark Phase 2 as done with a link to this file.

**Step 4:** Run `vp run verify`. Compare the three command outputs with Task 1. Start the page with `vp run start --finder prepared --port 4310`, open it in the browser and check the first screen and the console.

**Step 5:** Ask a code reviewer who did not write the change to review the phase. Fix what it finds, write the result at the end of this file, and commit.

---

## Not in this phase

- **CI on every push.** There is no remote repository. When one exists, a workflow runs `vp install` and `vp run verify`, then `vp run -r build`.
- **Editor settings.** A shared `.vscode/settings.json` with format on save is a small follow-up if more people join.
- **Moving code rules into the linter.** The rules of `tooling/code-rules` stay. A custom lint plugin could express "no comments" later, but only if it is exactly as strict.
- **Node update.** `vp install` warns that two indirect packages ask for Node 24.15 or newer. Everything works on 24.11.1. Raising the pin is its own small change with a full test run.

## Risks

| Risk | What limits it |
| --- | --- |
| The formatter changes the meaning of a file | It only moves text. All tests and the three command outputs are compared before the commit |
| The formatting commit hides real changes | It holds nothing but formatter output, and the settings are committed before it |
| A lint fix changes how text is split into characters | A failing test with an emoji and an accented letter comes first |
| The hook blocks a commit for a reason nobody understands | The hook runs one command, `vp check --fix --deny-warnings`, which can be run by hand to see the same message |
| A later change switches the check off | The new test in `tooling/code-rules` fails |

## Results

Done on 2026-12-28 on `master`, from `build: set the formatter to the style the code already has` on.

| Check | Result |
| --- | --- |
| Formatting commit | 127 files, formatter output only. Markdown, the lockfile and the saved test data are untouched |
| After formatting | All tests pass, the page builds, and `vp run cases`, `vp run list` and `vp run list --finder rules` print the same as before |
| Linter | No errors and no warnings in 230 files. A mistake planted in a `.vue` file was reported |
| `vp run verify` | Runs `vp check --deny-warnings` first. 4,092 tests pass. A second run replays 24 of 25 tasks |
| Commit hook | A staged file with a wrong format was formatted. A staged lint error stopped the commit |

### What was done differently from this plan

- **The `suspicious` rules stay off.** Switched on, they report 82 places: shadowed names, where a helper function stands, type assertions and missing `return` values. Almost all are opinions on style, and none was a mistake. `correctness` is an error, and the type-aware rules that warn by default fail through `--deny-warnings`.
- **The two "spread on a string" findings changed no behaviour.** Both places need code points, so they now use `Array.from`. A new test shows that a quote after an emoji and an accented letter is marked at the right place.
- **The server start returns a value with two shapes,** `{ outcome: 'started' }` or `{ outcome: 'failed', reason }`. The old type could not tell the two apart.
- **`vp hooks` exists only in the repository's own Vite+.** An older `vp` installed on the computer does not know the command. Use `./node_modules/.bin/vp hooks status`, or update the installed `vp`. The hook itself works with both.
- **The test that keeps the checks on is wider than planned.** It also fails when the `staged` block is missing or when `vp check` leaves the `verify` command.
- **Help texts named `npm` commands** that no longer exist. They were corrected in a commit before this phase.

### Independent review

A code reviewer who did not write the change reviewed all commits of the phase and approved it, with no critical or important finding. It confirmed that the formatting commit holds formatter output only, also in the Vue templates. Two small notes stay as they are: the test that looks for the quality blocks expects the indentation the formatter writes, and the hook file has no first line that names a shell, because the Vite+ dispatcher reads it.


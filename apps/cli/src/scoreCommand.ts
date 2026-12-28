import { mkdir, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { reportScore } from '@open-requests/core/report'
import { reasonsGateFails, scoreCases } from '@open-requests/core/score'
import { readCaseSet } from '@open-requests/mailbox/caseSets'
import { checkThreads } from '@open-requests/mailbox/checkThreads'
import type { TokensUsed } from '@open-requests/core/aiSpending'
import { createFinder } from '@open-requests/mailbox/finders'

const { values } = parseArgs({
  options: {
    set: { type: 'string', default: 'practice' },
    finder: { type: 'string', default: 'rules' },
    runs: { type: 'string', default: '1' },
  },
})

const runCount = Number(values.runs)
if (!Number.isInteger(runCount) || runCount < 1) throw new Error('--runs must be a whole number of 1 or more')

const cases = readCaseSet(values.set)
const threads = cases.map(({ thread }) => thread)
const tokens: TokensUsed = { input: 0, output: 0 }
const findQuestions = createFinder(values.finder, ({ input, output }) => {
  tokens.input += input
  tokens.output += output
})

const runs = []
for (let run = 1; run <= runCount; run += 1) {
  const results = await checkThreads(threads, findQuestions, console.error)
  const score = scoreCases(cases, results)
  runs.push({ score, answers: results.map(({ thread, answer }) => ({ caseId: thread.id, answer })) })
  console.log(`\nRun ${run}: ${values.finder} on ${cases.length} ${values.set} threads\n${reportScore(score)}`)
}

const checkedAt = new Date().toISOString()
const file = `results/${checkedAt.slice(0, 19).replaceAll(':', '-')}-${values.set}-${values.finder}.json`
await mkdir('results', { recursive: true })
await writeFile(file, `${JSON.stringify({ checkedAt, ...values, tokens, runs }, null, 2)}\n`)
console.log(`\nTokens: ${tokens.input} in, ${tokens.output} out\nSaved ${file}`)

if (runs.some(({ score }) => reasonsGateFails(score).length > 0)) process.exitCode = 1

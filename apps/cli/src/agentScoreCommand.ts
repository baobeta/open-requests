import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import Anthropic from '@anthropic-ai/sdk'
import { DEFAULT_AGENT_MODEL, describeModelProblem } from '@open-requests/core/agentModel'
import { reasonsAgentGateFails, reportAgentScore, scoreAgent } from '@open-requests/core/agentScore'
import { prepareDrafts } from '@open-requests/agent/agentRun'
import { AGENT_TESTS } from './agentTests.ts'
import { createDraftStore } from '@open-requests/files/draftStore'
import type { TokensUsed } from '@open-requests/mailbox/finders'
import { inventedMailbox } from '@open-requests/mailbox/mailbox'

const { values } = parseArgs({
  options: {
    model: { type: 'string', default: DEFAULT_AGENT_MODEL },
    runs: { type: 'string', default: '1' },
    set: { type: 'string', default: 'known' },
  },
})

const { model } = values
const modelProblem = describeModelProblem(model)
if (modelProblem) throw new Error(modelProblem)
const runCount = Number(values.runs)
if (!Number.isInteger(runCount) || runCount < 1) throw new Error('--runs must be a whole number of 1 or more')

const readTest = AGENT_TESTS[values.set]
if (!readTest) throw new Error(`--set must be one of: ${Object.keys(AGENT_TESTS).join(', ')}`)

const { readNow } = inventedMailbox
const { cases, ...material } = await readTest()
const { items, threads, files, contacts, roles } = material
const requests = items.filter(({ id }) => cases.some(({ requestId }) => requestId === id))

const client = new Anthropic()
const tokens: TokensUsed = { input: 0, output: 0 }
const reportTokens = ({ input, output }: TokensUsed): void => {
  tokens.input += input
  tokens.output += output
}

const temporaryFolder = await mkdtemp(join(tmpdir(), 'agent-score-'))
const runs = []
try {
  for (let run = 1; run <= runCount; run += 1) {
    const drafts = createDraftStore(join(temporaryFolder, `run-${run}.json`))
    const agentRuns = await prepareDrafts(
      requests,
      { requests: { items, threads }, drafts, files, contacts, roles },
      { client, model, today: readNow(), reportTokens },
    )
    const answers = agentRuns.map(({ request, result }) => ({ requestId: request.id, result }))
    const score = scoreAgent(cases, answers, material)
    runs.push({ score, answers })
    console.log(`\nRun ${run}: ${model} on ${cases.length} ${values.set} requests\n${reportAgentScore(score)}`)
  }
} finally {
  await rm(temporaryFolder, { recursive: true, force: true })
}

const checkedAt = new Date().toISOString()
const file = `results/${checkedAt.slice(0, 19).replaceAll(':', '-')}-agent-${values.set}-${model}.json`
await mkdir('results', { recursive: true })
await writeFile(file, `${JSON.stringify({ checkedAt, set: values.set, model, tokens, runs }, null, 2)}\n`)
console.log(`\nTokens: ${tokens.input} in, ${tokens.output} out\nSaved ${file}\nNothing was sent`)

if (runs.some(({ score }) => reasonsAgentGateFails(score).length > 0)) process.exitCode = 1

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import Anthropic from '@anthropic-ai/sdk'
import { agentCases } from '../cases/agentCases.ts'
import { practiceCases } from '../cases/practice.ts'
import { DEFAULT_AGENT_MODEL, describeModelProblem } from '../core/agentModel.ts'
import { reasonsAgentGateFails, reportAgentScore, scoreAgent } from '../core/agentScore.ts'
import { buildList } from '../core/list.ts'
import { prepareDrafts } from './agentRun.ts'
import { createDraftStore } from './draftStore.ts'
import type { TokensUsed } from './finders.ts'
import { inventedMailbox } from './mailbox.ts'

const { values } = parseArgs({
  options: {
    model: { type: 'string', default: DEFAULT_AGENT_MODEL },
    runs: { type: 'string', default: '1' },
  },
})

const { model } = values
const modelProblem = describeModelProblem(model)
if (modelProblem) throw new Error(modelProblem)
const runCount = Number(values.runs)
if (!Number.isInteger(runCount) || runCount < 1) throw new Error('--runs must be a whole number of 1 or more')

const { projects, files, contacts, roles, readNow } = inventedMailbox
const threads = practiceCases.map(({ thread }) => thread)
const { items } = buildList(
  practiceCases.map(({ thread, expected }) => ({ thread, answer: { outcome: 'checked', found: expected } })),
  projects,
  readNow(),
)
const requests = items.filter(({ id }) => agentCases.some(({ requestId }) => requestId === id))
const material = { items, threads, files, contacts, roles }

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
    const score = scoreAgent(agentCases, answers, material)
    runs.push({ score, answers })
    console.log(`\nRun ${run}: ${model} on ${agentCases.length} requests\n${reportAgentScore(score)}`)
  }
} finally {
  await rm(temporaryFolder, { recursive: true, force: true })
}

const checkedAt = new Date().toISOString()
const file = `results/${checkedAt.slice(0, 19).replaceAll(':', '-')}-agent-${model}.json`
await mkdir('results', { recursive: true })
await writeFile(file, `${JSON.stringify({ checkedAt, model, tokens, runs }, null, 2)}\n`)
console.log(`\nTokens: ${tokens.input} in, ${tokens.output} out\nSaved ${file}\nNothing was sent`)

if (runs.some(({ score }) => reasonsAgentGateFails(score).length > 0)) process.exitCode = 1

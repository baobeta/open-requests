import { parseArgs } from 'node:util'
import Anthropic from '@anthropic-ai/sdk'
import { chooseRequests, DEFAULT_REQUEST_LIMIT } from '@open-requests/core/agentChoice'
import { DEFAULT_AGENT_MODEL, describeModelProblem } from '@open-requests/core/agentModel'
import { reportAgentRun } from '@open-requests/core/agentResult'
import { describeBrokenDrafts } from '@open-requests/core/savedDrafts'
import { prepareDrafts } from '@open-requests/agent/agentRun'
import { checkMailbox } from '@open-requests/mailbox/checkMailbox'
import type { TokensUsed } from '@open-requests/core/aiSpending'
import { inventedMailbox } from '@open-requests/mailbox/mailbox'
import { openStore } from '@open-requests/store/openStore'

const stop: (message: string) => never = (message) => {
  console.error(message)
  process.exit(1)
}

const { values } = parseArgs({
  options: {
    model: { type: 'string', default: DEFAULT_AGENT_MODEL },
    limit: { type: 'string', default: String(DEFAULT_REQUEST_LIMIT) },
    project: { type: 'string' },
    request: { type: 'string' },
    finder: { type: 'string', default: 'prepared' },
    again: { type: 'boolean', default: false },
  },
})

const { model, project, request, again } = values
const modelProblem = describeModelProblem(model)
if (modelProblem) stop(modelProblem)
const limit = Number(values.limit)
if (!Number.isInteger(limit) || limit < 1) stop('--limit must be a whole number of 1 or more')

const storage = await openStore(process.env, 'invented')
if (storage.outcome === 'failed') stop(storage.reason)
const { store } = storage
const saved = await store.readDrafts()
if (saved.outcome === 'broken') stop(describeBrokenDrafts(saved.reason))

const { files, contacts, roles, readNow } = inventedMailbox
const readCurrentTime = (): Date => new Date()
const checked = await checkMailbox(inventedMailbox, values.finder, {
  store,
  readCurrentTime,
  log: console.log,
  reportFailure: console.error,
})
if (checked.outcome === 'failed') stop(checked.reason)
const { list: requests } = checked
const choice = chooseRequests(requests.items, saved.drafts, { project, request, limit, again })
if (choice.outcome === 'failed') stop(choice.reason)
if (choice.withDraftCount > 0 && !again) {
  console.log(`Skipped because they have a draft: ${choice.withDraftCount}. Use --again to prepare them again`)
}
console.log(`Requests to prepare with ${model}: ${choice.requests.length}`)

const tokens: TokensUsed = { input: 0, output: 0 }
const runs = await prepareDrafts(
  choice.requests,
  { requests, drafts: store, files, contacts, roles, readCurrentTime },
  {
    client: new Anthropic(),
    model,
    today: readNow(),
    reportTokens: ({ input, output }) => {
      tokens.input += input
      tokens.output += output
    },
  },
  (run) => console.log(`\n${reportAgentRun(run)}`),
)
await store.close()

const savedCount = runs.filter(({ result }) => result.outcome === 'saved').length
console.log(`\nDrafts saved: ${savedCount} of ${runs.length}, in the database`)
console.log(`Agent tokens: ${tokens.input} in, ${tokens.output} out\nNothing was sent`)

if (savedCount < runs.length) process.exitCode = 1

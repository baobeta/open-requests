import type Anthropic from '@anthropic-ai/sdk'
import { mcpTools, type MCPClientLike } from '@anthropic-ai/sdk/helpers/beta/mcp'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { AGENT_PROMPT, describeTask } from '@open-requests/core/agentPrompt'
import { describeRunWithoutDraft, type AgentResult, type AgentRun } from '@open-requests/core/agentResult'
import type { Draft } from '@open-requests/core/draft'
import type { ListItem } from '@open-requests/core/list'
import type { TokensUsed } from '@open-requests/mailbox/finders'
import type { DraftStore } from '@open-requests/store/store'
import { createRequestServer, type RequestServerParts } from './mcpServer.ts'

const LONGEST_REPLY_IN_TOKENS = 16000
const THINKING_EFFORT = 'medium'
const MOST_STEPS = 12
const REQUESTS_AT_ONCE = 5

export type AgentSettings = {
  client: Anthropic
  model: string
  today: Date
  reportTokens: (tokens: TokensUsed) => void
}

const countTokens = (usage: Anthropic.Beta.Messages.BetaUsage): TokensUsed => ({
  input: usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
  output: usage.output_tokens,
})

const rememberSavedDraft = (drafts: DraftStore) => {
  let savedDraft: Draft | null = null
  const watchedDrafts: DraftStore = {
    readDrafts: drafts.readDrafts,
    saveDraft: async (draft, savedAt) => {
      const saved = await drafts.saveDraft(draft, savedAt)
      if (saved.outcome === 'saved') savedDraft = draft
      return saved
    },
  }
  return { watchedDrafts, readSavedDraft: (): Draft | null => savedDraft }
}

const connectToServerFor = async (request: ListItem, parts: RequestServerParts): Promise<Client> => {
  const onlyThisRequest = {
    items: [request],
    threads: parts.requests.threads.filter(({ id }) => id === request.threadId),
  }
  const mcpClient = new Client({ name: 'open-requests-agent', version: '0.1.0' })
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  await createRequestServer({ ...parts, requests: onlyThisRequest }).connect(serverSide)
  await mcpClient.connect(clientSide)
  return mcpClient
}

const workOnRequest = async (
  request: ListItem,
  mcpClient: Client,
  { client, model, today, reportTokens }: AgentSettings,
  readSavedDraft: () => Draft | null,
): Promise<AgentResult> => {
  const { tools } = await mcpClient.listTools()
  const runner = client.beta.messages.toolRunner({
    model,
    max_tokens: LONGEST_REPLY_IN_TOKENS,
    max_iterations: MOST_STEPS,
    system: AGENT_PROMPT,
    messages: [{ role: 'user', content: describeTask(request, today) }],
    tools: mcpTools(tools, mcpClient as MCPClientLike),
    output_config: { effort: THINKING_EFFORT },
    cache_control: { type: 'ephemeral' },
    thread: false,
  })
  let stopReason: string | null = null
  for await (const message of runner) {
    reportTokens(countTokens(message.usage))
    stopReason = message.stop_reason
    if (stopReason === 'tool_use') await runner.generateToolResponse()
    const draft = readSavedDraft()
    if (draft) return { outcome: 'saved', draft }
  }
  return { outcome: 'failed', reason: describeRunWithoutDraft(stopReason) }
}

const prepareDraft = async (
  request: ListItem,
  parts: RequestServerParts,
  settings: AgentSettings,
): Promise<AgentResult> => {
  const { watchedDrafts, readSavedDraft } = rememberSavedDraft(parts.drafts)
  try {
    const mcpClient = await connectToServerFor(request, { ...parts, drafts: watchedDrafts })
    try {
      return await workOnRequest(request, mcpClient, settings, readSavedDraft)
    } finally {
      await mcpClient.close()
    }
  } catch (error) {
    return { outcome: 'failed', reason: error instanceof Error ? error.message : String(error) }
  }
}

export const prepareDrafts = async (
  requests: ListItem[],
  parts: RequestServerParts,
  settings: AgentSettings,
  reportRun: (run: AgentRun) => void = () => {},
): Promise<AgentRun[]> => {
  const prepareAndReport = async (request: ListItem): Promise<AgentRun> => {
    const run = { request, result: await prepareDraft(request, parts, settings) }
    reportRun(run)
    return run
  }
  const runs: AgentRun[] = []
  for (let start = 0; start < requests.length; start += REQUESTS_AT_ONCE) {
    const group = requests.slice(start, start + REQUESTS_AT_ONCE)
    runs.push(...(await Promise.all(group.map(prepareAndReport))))
  }
  return runs
}

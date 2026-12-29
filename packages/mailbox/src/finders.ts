import Anthropic, { APIError } from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { prepareAnswer } from '@open-requests/cases/prepared'
import { readTokensUsed, type TokensUsed } from '@open-requests/core/aiSpending'
import { canBeFromClaude, NOT_AN_ANSWER_OF_CLAUDE } from '@open-requests/core/claudeCall'
import {
  claudeAnswerSchema,
  describeThread,
  LONGEST_REPLY_IN_TOKENS,
  readClaudeReply,
  SYSTEM_PROMPT,
} from '@open-requests/core/claudePrompt'
import { describeUnknownFinder, readFinderChoice } from '@open-requests/core/finder'
import { findWithWordRules } from '@open-requests/core/wordRules'
import type { QuestionFinder } from './checkThreads.ts'

const THINKING_EFFORT = 'medium'
const LONGEST_SILENCE_IN_MILLISECONDS = 60_000
const LONGEST_CALL_IN_MILLISECONDS = 180_000

type ReportTokens = (tokens: TokensUsed) => void

type AskClaude = (request: Anthropic.MessageCreateParamsNonStreaming) => Promise<Anthropic.Message>

type TimeLimits = { longestSilence: number; longestCall: number }

const describeAnswerFormat = (): Anthropic.JSONOutputFormat => {
  const { type, schema } = zodOutputFormat(claudeAnswerSchema)
  return { type, schema }
}

export const createClaudeFinder =
  (askClaude: AskClaude, model: string, reportTokens: ReportTokens): QuestionFinder =>
  async (thread) => {
    const response = await askClaude({
      model,
      max_tokens: LONGEST_REPLY_IN_TOKENS,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: describeThread(thread) }],
      output_config: { effort: THINKING_EFFORT, format: describeAnswerFormat() },
    })
    const tokens = readTokensUsed(response)
    if (tokens) reportTokens(tokens)
    const text = response.content.find((block) => block.type === 'text')?.text
    return readClaudeReply(thread, { stopReason: response.stop_reason, text })
  }

const wordRulesFinder: QuestionFinder = async (thread) => ({ outcome: 'checked', found: findWithWordRules(thread) })

const preparedFinder: QuestionFinder = async ({ id }) => prepareAnswer(id)

type MakeFinder = (finderName: string, reportTokens: ReportTokens) => QuestionFinder

const createFinderWith =
  (prepareToAsk: () => AskClaude): MakeFinder =>
  (finderName, reportTokens) => {
    const choice = readFinderChoice(finderName)
    switch (choice.kind) {
      case 'prepared':
        return preparedFinder
      case 'rules':
        return wordRulesFinder
      case 'claude':
        return createClaudeFinder(prepareToAsk(), choice.model, reportTokens)
      case 'unknown':
        throw new Error(describeUnknownFinder(choice))
    }
  }

export const createFinder = createFinderWith(() => {
  const client = new Anthropic()
  return (request) => client.messages.create(request)
})

const isEndWithoutProblem = (error: unknown): boolean =>
  error instanceof Error && !(error instanceof APIError) && error.cause === undefined

const readStream = async (stream: ReturnType<Anthropic['messages']['stream']>): Promise<Anthropic.Message> => {
  let hasReadEvent = false
  stream.on('streamEvent', () => {
    hasReadEvent = true
  })
  try {
    return await stream.finalMessage()
  } catch (error) {
    const requestId = stream.request_id ?? null
    const contentType = stream.response?.headers.get('content-type') ?? null
    if (!isEndWithoutProblem(error) || canBeFromClaude({ hasReadEvent, requestId, contentType })) throw error
    throw Object.assign(new Error(NOT_AN_ANSWER_OF_CLAUDE), { code: NOT_AN_ANSWER_OF_CLAUDE })
  }
}

export const createFinderWithin = ({ longestSilence, longestCall }: TimeLimits): MakeFinder =>
  createFinderWith(() => {
    const client = new Anthropic({
      maxRetries: 0,
      logLevel: 'off',
      timeout: longestSilence,
      streamIdleTimeout: longestSilence,
    })
    return (request) => readStream(client.messages.stream(request, { signal: AbortSignal.timeout(longestCall) }))
  })

export const createFinderWithoutRetries = createFinderWithin({
  longestSilence: LONGEST_SILENCE_IN_MILLISECONDS,
  longestCall: LONGEST_CALL_IN_MILLISECONDS,
})

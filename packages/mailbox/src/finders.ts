import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { prepareAnswer } from '@open-requests/cases/prepared'
import type { TokensUsed } from '@open-requests/core/aiSpending'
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

type ReportTokens = (tokens: TokensUsed) => void

export const createClaudeFinder =
  (client: Pick<Anthropic, 'messages'>, model: string, reportTokens: ReportTokens): QuestionFinder =>
  async (thread) => {
    const response = await client.messages.create({
      model,
      max_tokens: LONGEST_REPLY_IN_TOKENS,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: describeThread(thread) }],
      output_config: { effort: THINKING_EFFORT, format: zodOutputFormat(claudeAnswerSchema) },
    })
    reportTokens({ input: response.usage.input_tokens, output: response.usage.output_tokens })
    const text = response.content.find((block) => block.type === 'text')?.text
    return readClaudeReply(thread, { stopReason: response.stop_reason, text })
  }

const wordRulesFinder: QuestionFinder = async (thread) => ({ outcome: 'checked', found: findWithWordRules(thread) })

const preparedFinder: QuestionFinder = async ({ id }) => prepareAnswer(id)

type MakeFinder = (finderName: string, reportTokens: ReportTokens) => QuestionFinder

const createFinderWith =
  (createClient: () => Anthropic): MakeFinder =>
  (finderName, reportTokens) => {
    const choice = readFinderChoice(finderName)
    switch (choice.kind) {
      case 'prepared':
        return preparedFinder
      case 'rules':
        return wordRulesFinder
      case 'claude':
        return createClaudeFinder(createClient(), choice.model, reportTokens)
      case 'unknown':
        throw new Error(describeUnknownFinder(choice))
    }
  }

export const createFinder = createFinderWith(() => new Anthropic())

export const createFinderWithoutRetries = createFinderWith(() => new Anthropic({ maxRetries: 0, logLevel: 'off' }))

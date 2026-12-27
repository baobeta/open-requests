import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { claudeAnswerSchema, describeThread, readClaudeReply, SYSTEM_PROMPT } from '../core/claudePrompt.ts'
import { findWithWordRules } from '../core/wordRules.ts'
import type { QuestionFinder } from './checkThreads.ts'

export type TokensUsed = { input: number; output: number }

type ReportTokens = (tokens: TokensUsed) => void

export const createClaudeFinder =
  (client: Pick<Anthropic, 'messages'>, model: string, reportTokens: ReportTokens): QuestionFinder =>
  async (thread) => {
    const response = await client.messages.create({
      model,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: describeThread(thread) }],
      output_config: { effort: 'medium', format: zodOutputFormat(claudeAnswerSchema) },
    })
    reportTokens({ input: response.usage.input_tokens, output: response.usage.output_tokens })
    const text = response.content.find((block) => block.type === 'text')?.text
    return readClaudeReply({ stopReason: response.stop_reason, text })
  }

const wordRulesFinder: QuestionFinder = async (thread) => ({ outcome: 'checked', found: findWithWordRules(thread) })

export const createFinder = (finderName: string, reportTokens: ReportTokens): QuestionFinder =>
  finderName === 'rules' ? wordRulesFinder : createClaudeFinder(new Anthropic(), finderName, reportTokens)

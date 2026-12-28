import type { Logger } from 'pino'
import { createProgramLog } from './programLog.ts'

export type TestLog = { log: Logger; lines: string[]; reported: string[] }

export const collectLog = (): TestLog => {
  const lines: string[] = []
  const reported: string[] = []
  const write = (line: string): void => {
    lines.push(line)
    const { event, text } = JSON.parse(line) as { event: string; text?: string }
    if (event === 'report' && text !== undefined) reported.push(text)
  }
  return { log: createProgramLog({ write }), lines, reported }
}

import type { CommandResult } from '@open-requests/core/commandResult'

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const finish = async (run: () => Promise<CommandResult>): Promise<CommandResult> => {
  try {
    return await run()
  } catch (error) {
    return { outcome: 'failed', reason: reasonOf(error) }
  }
}

export const runCommand = async (run: () => Promise<CommandResult>): Promise<void> => {
  const result = await finish(run)
  if (result.outcome === 'done') return console.log(result.text)
  console.error(result.reason)
  process.exitCode = 1
}

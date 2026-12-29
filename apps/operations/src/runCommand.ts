const SIGNALS_TO_STOP = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const

const describeProblem = (error: unknown): string => (error instanceof Error ? error.message : String(error))

export type CommandParts = {
  run: (signal: AbortSignal) => Promise<number>
  cleanUp?: () => Promise<boolean>
}

export const runCommand = async ({ run, cleanUp = async () => true }: CommandParts): Promise<void> => {
  const interruption = new AbortController()
  const { signal } = interruption
  for (const name of SIGNALS_TO_STOP) process.on(name, () => interruption.abort(new Error(`Stopped by ${name}`)))
  try {
    process.exitCode = await run(signal)
  } catch (error) {
    console.error(describeProblem(signal.aborted ? signal.reason : error))
    process.exitCode = 1
  } finally {
    if (!(await cleanUp())) process.exitCode = 1
  }
}

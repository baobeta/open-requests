const LONGEST_STOP_IN_MILLISECONDS = 8_000

export const stopOnSignal = (close: () => Promise<void>): void => {
  let isStopping = false
  const stop = async (): Promise<void> => {
    if (isStopping) process.exit(1)
    isStopping = true
    setTimeout(() => process.exit(1), LONGEST_STOP_IN_MILLISECONDS).unref()
    await close()
    process.exit(0)
  }
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, stop)
}

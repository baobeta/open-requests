const LONGEST_STOP_IN_MILLISECONDS = 10_000

export const stopOnSignal = (close: () => Promise<void>): void => {
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, async () => {
      setTimeout(() => process.exit(1), LONGEST_STOP_IN_MILLISECONDS).unref()
      await close()
      process.exit(0)
    })
  }
}

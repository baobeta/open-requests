import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { stopOnSignal } from './stopOnSignal.ts'

const LONGEST_STOP_IN_MILLISECONDS = 10_000

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  process.removeAllListeners('SIGINT')
  process.removeAllListeners('SIGTERM')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const stopWith = (close: () => Promise<void>, signal: 'SIGINT' | 'SIGTERM') => {
  const exit = vi.spyOn(process, 'exit').mockImplementation((() => {}) as typeof process.exit)
  stopOnSignal(close)
  process.emit(signal)
  return exit
}

test.each(['SIGINT', 'SIGTERM'] as const)('a program ends after %s as soon as everything is closed', async (signal) => {
  const closed = Promise.withResolvers<void>()
  const exit = stopWith(() => closed.promise, signal)
  await vi.advanceTimersByTimeAsync(LONGEST_STOP_IN_MILLISECONDS - 1)
  expect(exit).not.toHaveBeenCalled()
  closed.resolve()
  await vi.advanceTimersByTimeAsync(0)
  expect(exit).toHaveBeenCalledExactlyOnceWith(0)
})

test('a program that waits for work that does not end stops after 10 seconds', async () => {
  const exit = stopWith(() => new Promise(() => {}), 'SIGINT')
  await vi.advanceTimersByTimeAsync(LONGEST_STOP_IN_MILLISECONDS)
  expect(exit).toHaveBeenCalledExactlyOnceWith(1)
})

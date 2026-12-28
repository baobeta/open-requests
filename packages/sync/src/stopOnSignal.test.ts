import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { stopOnSignal } from './stopOnSignal.ts'

const LONGEST_STOP_IN_MILLISECONDS = 8_000
const LONGEST_RUN_IN_MILLISECONDS = 20_000
const SOON_IN_MILLISECONDS = 2_000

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

test('a program that waits for work that does not end stops after 8 seconds, before a container is killed', async () => {
  const exit = stopWith(() => new Promise(() => {}), 'SIGINT')
  await vi.advanceTimersByTimeAsync(LONGEST_STOP_IN_MILLISECONDS)
  expect(exit).toHaveBeenCalledExactlyOnceWith(1)
})

test.each([
  ['SIGTERM', 'SIGTERM'],
  ['SIGINT', 'SIGTERM'],
] as const)(
  'a real program that cannot stop after %s goes on until a second signal, %s, ends it at once',
  { timeout: LONGEST_RUN_IN_MILLISECONDS },
  async (first, second) => {
    vi.useRealTimers()
    const code = `
      import { stopOnSignal } from './src/stopOnSignal.ts'
      stopOnSignal(() => {
        console.log('stopping')
        return new Promise(() => {})
      })
      setInterval(() => {}, 1000)
      console.log('started')
    `
    const program = spawn(process.execPath, ['--input-type=module', '--eval', code], {
      timeout: LONGEST_RUN_IN_MILLISECONDS,
      killSignal: 'SIGKILL',
    })
    await once(program.stdout, 'data')
    program.kill(first)
    await once(program.stdout, 'data')
    expect(program.exitCode).toBeNull()
    const askedAt = performance.now()
    program.kill(second)
    const [exitCode] = await once(program, 'exit')
    expect(exitCode).toBe(1)
    expect(performance.now() - askedAt).toBeLessThan(SOON_IN_MILLISECONDS)
  },
)

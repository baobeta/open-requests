import { setTimeout as wait } from 'node:timers/promises'
import { afterEach, describe, expect, test, vi } from 'vite-plus/test'
import type { EndOfCheck } from '@open-requests/core/mailboxCheck'
import type { TakenJob } from '@open-requests/store/jobs'
import { startChecks, type Checks, type ChecksParts } from './startChecks.ts'
import { testSettings } from './testMailbox.ts'

const LONGEST_PAUSE = 3_600_000
const CHECKED: EndOfCheck = { outcome: 'checked' }
const NOTHING_DUE = { outcome: 'nothing-due' as const, nextDueAt: null }
const JOBS_WITHOUT_PEOPLE: Omit<ChecksParts['jobs'], 'takeDueJob'> = {
  readPeopleWithoutJob: async () => ({ outcome: 'read', personIds: [] }),
  planJob: async () => ({ outcome: 'saved' }),
  askForJob: async () => ({ outcome: 'held' }),
}

const makeJob = (personId: string): TakenJob => ({
  jobId: `job-of-${personId}`,
  personId,
  tries: 0,
  lockedUntil: '2026-11-20T09:10:00.000Z',
  wasAskedByPerson: false,
})

let checks: Checks

afterEach(() => checks.stop())

const start = (change: Partial<ChecksParts> = {}) => {
  const dueJobs: TakenJob[] = []
  const checked: string[] = []
  const reports: string[] = []
  const pauses: number[] = []
  const parts: ChecksParts = {
    jobs: {
      ...JOBS_WITHOUT_PEOPLE,
      takeDueJob: async () => {
        const job = dueJobs.shift()
        return job ? { outcome: 'taken', job } : NOTHING_DUE
      },
    },
    settings: testSettings,
    check: async ({ personId }) => {
      checked.push(personId)
      return CHECKED
    },
    readCurrentTime: () => new Date('2026-11-20T09:00:00.000Z'),
    chooseOffset: () => 0,
    pause: (milliseconds, signal) => {
      pauses.push(milliseconds)
      return wait(milliseconds, undefined, { signal })
    },
    longestPause: LONGEST_PAUSE,
    report: (line) => reports.push(line),
    ...change,
  }
  checks = startChecks(parts)
  return { parts, dueJobs, checked, reports, pauses }
}

const checkUntilStopped = (stopped: string[]): ChecksParts['check'] => {
  return ({ personId }, signal) =>
    new Promise((resolve) => {
      signal.addEventListener('abort', () => {
        stopped.push(personId)
        resolve({ outcome: 'interrupted' })
      })
    })
}

describe('a click on “Check for new email”', () => {
  test('starts the check at once, also when nothing was due for a long time', async () => {
    const { dueJobs, checked, pauses } = start()
    await vi.waitFor(() => expect(pauses).toHaveLength(2))
    dueJobs.push(makeJob('mia'))
    checks.wake()
    await vi.waitFor(() => expect(checked).toEqual(['mia']))
  })

  test('is not lost when it comes just before the next pause', async () => {
    const asked: ((answer: typeof NOTHING_DUE) => void)[] = []
    const answerAll = () => asked.splice(0).forEach((answer) => answer(NOTHING_DUE))
    const jobsAfterClick: TakenJob[] = []
    const { checked } = start({
      jobs: {
        ...JOBS_WITHOUT_PEOPLE,
        takeDueJob: async () => {
          const job = jobsAfterClick.shift()
          return job ? { outcome: 'taken', job } : new Promise((resolve) => asked.push(resolve))
        },
      },
    })
    await vi.waitFor(() => expect(asked).toHaveLength(2))
    jobsAfterClick.push(makeJob('mia'))
    checks.wake()
    answerAll()
    await vi.waitFor(() => expect(checked).toEqual(['mia']))
    answerAll()
  })

  test('does not make the server ask the database again and again', async () => {
    const { pauses } = start()
    await vi.waitFor(() => expect(pauses).toHaveLength(2))
    checks.wake()
    await vi.waitFor(() => expect(pauses).toHaveLength(4))
    await wait(20)
    expect(pauses).toHaveLength(4)
  })
})

describe('checks that break', () => {
  test('are named by the kind of the error only, and start again after a minute', async () => {
    let isBroken = true
    const jobsAfterBreak = [makeJob('mia')]
    const pauses: number[] = []
    const { reports, checked } = start({
      jobs: {
        ...JOBS_WITHOUT_PEOPLE,
        takeDueJob: async () => {
          if (isBroken) throw Object.assign(new Error('When is the visit?'), { code: 'EIO' })
          const job = jobsAfterBreak.shift()
          return job ? { outcome: 'taken', job } : NOTHING_DUE
        },
      },
      pause: (milliseconds, signal) => {
        pauses.push(milliseconds)
        isBroken = false
        return wait(pauses.length === 1 ? 1 : milliseconds, undefined, { signal })
      },
    })
    await vi.waitFor(() => expect(checked).toEqual(['mia']))
    expect(reports).toEqual(['The checks of the mailboxes broke and start again in 1 minute (EIO)'])
    expect(pauses[0]).toBe(60_000)
  })
})

describe('a check whose job is gone, because another program deleted the person or took the job', () => {
  const FAILED = { outcome: 'failed' as const, reason: 'The disk is full' }
  const LOST = { outcome: 'job-lost' as const }
  const HELD = { outcome: 'held' as const }

  const startWithLooks = (looks: Awaited<ReturnType<ChecksParts['jobs']['askForJob']>>[]) => {
    const dueJobs = [makeJob('mia')]
    const stopped: string[] = []
    const pausesBetweenLooks: number[] = []
    start({
      check: checkUntilStopped(stopped),
      jobs: {
        ...JOBS_WITHOUT_PEOPLE,
        takeDueJob: async () => {
          const job = dueJobs.shift()
          return job ? { outcome: 'taken', job } : NOTHING_DUE
        },
        askForJob: async () => looks.shift() ?? HELD,
      },
      pause: (milliseconds, signal) => {
        if (milliseconds === LONGEST_PAUSE) return wait(milliseconds, undefined, { signal })
        pausesBetweenLooks.push(milliseconds)
        return wait(1, undefined, { signal })
      },
    })
    return { stopped, pausesBetweenLooks, looks }
  }

  test('is stopped after a few seconds, so nothing more is read from Gmail', async () => {
    const { stopped, pausesBetweenLooks } = startWithLooks([HELD, LOST])
    await vi.waitFor(() => expect(stopped).toEqual(['mia']))
    expect(pausesBetweenLooks).toEqual([3_000, 3_000])
  })

  test('goes on when the database does not answer once', async () => {
    const { stopped, looks } = startWithLooks([FAILED, HELD])
    await vi.waitFor(() => expect(looks).toEqual([]))
    await wait(5)
    expect(stopped).toEqual([])
  })

  test('is not looked after any more when it has ended', async () => {
    const askForJob = vi.fn(async () => HELD)
    const dueJobs = [makeJob('mia')]
    const endedLooks: boolean[] = []
    const { checked, pauses } = start({
      jobs: {
        ...JOBS_WITHOUT_PEOPLE,
        askForJob,
        takeDueJob: async () => {
          const job = dueJobs.shift()
          return job ? { outcome: 'taken', job } : NOTHING_DUE
        },
      },
      pause: (milliseconds, signal) => {
        pauses.push(milliseconds)
        if (milliseconds !== LONGEST_PAUSE) signal.addEventListener('abort', () => endedLooks.push(true))
        return wait(milliseconds, undefined, { signal })
      },
    })
    await vi.waitFor(() => expect(checked).toEqual(['mia']))
    await vi.waitFor(() => expect(endedLooks).toEqual([true]))
    expect(askForJob).not.toHaveBeenCalled()
  })
})

describe('checks that are stopped', () => {
  test('end at once, and the ones that run learn it', async () => {
    const stopped: string[] = []
    const { dueJobs, pauses, reports } = start({ check: checkUntilStopped(stopped) })
    await vi.waitFor(() => expect(pauses).toHaveLength(2))
    dueJobs.push(makeJob('mia'), makeJob('tom'))
    checks.wake()
    await vi.waitFor(() => expect(dueJobs).toEqual([]))
    await checks.stop()
    expect(stopped).toEqual(['mia', 'tom'])
    expect(reports).toEqual([])
  })

  test('for one person who deletes everything, go on for the others', async () => {
    const stopped: string[] = []
    const { dueJobs, pauses } = start({ check: checkUntilStopped(stopped) })
    await vi.waitFor(() => expect(pauses).toHaveLength(2))
    dueJobs.push(makeJob('mia'), makeJob('tom'))
    checks.wake()
    await vi.waitFor(() => expect(dueJobs).toEqual([]))
    checks.stopCheckOf('mia')
    checks.stopCheckOf('nobody')
    await wait(5)
    expect(stopped).toEqual(['mia'])
  })
})

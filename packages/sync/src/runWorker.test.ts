import { setTimeout as wait } from 'node:timers/promises'
import { describe, expect, test, vi } from 'vite-plus/test'
import type { EndOfCheck } from '@open-requests/core/mailboxCheck'
import type { TakenJob } from '@open-requests/store/jobs'
import { checkMailbox } from './checkMailbox.ts'
import { runWorker, type WorkerParts } from './runWorker.ts'
import { makeAccount, makeThread, openTestMailboxes, testSettings } from './testMailbox.ts'

const NOW = new Date('2026-11-20T09:00:00.000Z')
const LONGEST_PAUSE = 5_000
const LONGEST_TEST_IN_MILLISECONDS = 60_000
const MILLISECONDS_PER_MINUTE = 60_000
const CHECKED: EndOfCheck = { outcome: 'checked' }
const SAVED = { outcome: 'saved' as const }
const failed = { outcome: 'failed' as const, reason: 'The disk is full' }

const makeJob = (jobId: string): TakenJob => ({
  jobId,
  personId: `person-of-${jobId}`,
  tries: 0,
  lockedUntil: '2026-11-20T09:10:00.000Z',
  wasAskedByPerson: false,
})

const prepareWorker = (jobIds: string[], change: Partial<WorkerParts> = {}) => {
  const stop = new AbortController()
  const waitingJobs = jobIds.map(makeJob)
  const reports: string[] = []
  const pauses: number[] = []
  const checked: string[] = []
  const parts: WorkerParts = {
    jobs: {
      readPeopleWithoutJob: async () => ({ outcome: 'read', personIds: [] }),
      planJob: async () => SAVED,
      takeDueJob: async () => {
        const job = waitingJobs.shift()
        return job ? { outcome: 'taken', job } : { outcome: 'nothing-due', nextDueAt: null }
      },
    },
    settings: testSettings,
    check: async ({ jobId }) => {
      checked.push(jobId)
      return CHECKED
    },
    readCurrentTime: () => NOW,
    chooseOffset: () => 0,
    pause: async (milliseconds) => {
      pauses.push(milliseconds)
      stop.abort()
    },
    longestPause: LONGEST_PAUSE,
    report: (line) => reports.push(line),
    signal: stop.signal,
    ...change,
  }
  return { parts, stop, waitingJobs, reports, pauses, checked }
}

const holdChecks = () => {
  const running: { jobId: string; finish: () => void }[] = []
  const check: WorkerParts['check'] = ({ jobId }) =>
    new Promise((resolve) => running.push({ jobId, finish: () => resolve(CHECKED) }))
  return { running, check }
}

const passTimeWhenBothLanesWait = (passTime: (milliseconds: number) => Promise<void>): WorkerParts['pause'] => {
  let waitingLanes: { milliseconds: number; goOn: () => void }[] = []
  return async (milliseconds) => {
    const turn = Promise.withResolvers<void>()
    waitingLanes.push({ milliseconds, goOn: turn.resolve })
    if (waitingLanes.length === 2) {
      const lanes = waitingLanes
      waitingLanes = []
      await passTime(Math.min(...lanes.map((lane) => lane.milliseconds)))
      for (const { goOn } of lanes) goOn()
    }
    return turn.promise
  }
}

test('a worker names the time since when a check is late, so the database can put it first', async () => {
  const { parts } = prepareWorker([])
  const takeDueJob = vi.fn(parts.jobs.takeDueJob)
  await runWorker({ ...parts, jobs: { ...parts.jobs, takeDueJob } })
  const lateSince = new Date(NOW.getTime() - testSettings.checkEveryMinutes * MILLISECONDS_PER_MINUTE)
  expect(takeDueJob).toHaveBeenCalledWith({ now: NOW.toISOString(), lateSince: lateSince.toISOString() })
})

test(
  'a new email reaches the database without anybody asking for it',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async () => {
    const world = await openTestMailboxes()
    const mia = makeAccount('mia')
    const personId = await world.signIn(mia)
    const stop = new AbortController()
    const reports: string[] = []
    let hasNewEmail = false
    await runWorker({
      jobs: world.jobs,
      settings: testSettings,
      check: (job, signal) => checkMailbox(job, { ...world.parts, signal }),
      readCurrentTime: world.parts.readCurrentTime,
      chooseOffset: () => 0.5,
      longestPause: 5 * MILLISECONDS_PER_MINUTE,
      report: (line) => reports.push(line),
      signal: stop.signal,
      pause: passTimeWhenBothLanesWait(async (milliseconds) => {
        world.passMinutes(milliseconds / MILLISECONDS_PER_MINUTE)
        const threadIds = await world.readThreadIds(personId)
        if (threadIds.includes('window')) stop.abort()
        if (threadIds.length > 0 && !hasNewEmail) {
          hasNewEmail = true
          world.google.openMailbox(mia).addThread(makeThread('window'))
        }
      }),
    })
    expect(await world.readThreadIds(personId)).toEqual(['fence-of-mia', 'visit-of-mia', 'window'])
    expect(reports).toEqual([])
    await world.close()
  },
)

describe('when the worker starts', () => {
  test('everybody without a planned check gets one, spread over the time between two checks', async () => {
    const offsets = [0, 0.4]
    const planned: unknown[] = []
    const visits: string[] = []
    const { parts } = prepareWorker([], { chooseOffset: () => offsets.shift() ?? 1 })
    await runWorker({
      ...parts,
      jobs: {
        ...parts.jobs,
        readPeopleWithoutJob: async (visitedSince) => {
          visits.push(visitedSince)
          return { outcome: 'read', personIds: ['mia', 'tom'] }
        },
        planJob: async (personId, plan) => {
          planned.push({ personId, ...plan })
          return SAVED
        },
      },
    })
    expect(visits).toEqual(['2026-11-06T09:00:00.000Z'])
    expect(planned).toEqual([
      { personId: 'mia', dueAt: '2026-11-20T09:00:00.000Z', isAskedByPerson: false },
      { personId: 'tom', dueAt: '2026-11-20T09:06:00.000Z', isAskedByPerson: false },
    ])
  })

  test.each(['readPeopleWithoutJob', 'planJob'] as const)(
    'a database that fails at %s is asked again after a minute, and due checks run meanwhile',
    async (step) => {
      const { parts, stop, reports, checked } = prepareWorker(['visit'])
      const pauses: number[] = []
      let isBroken = true
      let plannedPeople = 0
      const jobs: WorkerParts['jobs'] = {
        ...parts.jobs,
        readPeopleWithoutJob: async () =>
          isBroken && step === 'readPeopleWithoutJob' ? failed : { outcome: 'read', personIds: ['mia'] },
        planJob: async () => {
          if (isBroken) return failed
          plannedPeople += 1
          stop.abort()
          return SAVED
        },
      }
      const pause = async (milliseconds: number) => {
        pauses.push(milliseconds)
        await wait(1)
        if (milliseconds === MILLISECONDS_PER_MINUTE) isBroken = false
      }
      await runWorker({ ...parts, jobs, pause })
      expect(plannedPeople).toBe(1)
      expect(checked).toEqual(['visit'])
      expect(pauses).toContain(MILLISECONDS_PER_MINUTE)
      expect(reports).toEqual(['The checks could not be planned (The disk is full)'])
    },
  )
})

describe('while the worker runs', () => {
  test('two mailboxes are checked at once, never more', async () => {
    const { running, check } = holdChecks()
    const { parts, waitingJobs } = prepareWorker(['one', 'two', 'three'], { check })
    const worker = runWorker(parts)
    await wait(5)
    expect(running.map(({ jobId }) => jobId)).toEqual(['one', 'two'])
    expect(waitingJobs).toHaveLength(1)
    running[0]?.finish()
    await wait(5)
    expect(running.map(({ jobId }) => jobId)).toEqual(['one', 'two', 'three'])
    for (const { finish } of running) finish()
    await worker
  })

  test('it waits until the next check is due, and looks now and then for a new one', async () => {
    const waitWith = async (nextDueAt: string | null) => {
      const { parts, pauses } = prepareWorker([])
      await runWorker({
        ...parts,
        jobs: { ...parts.jobs, takeDueJob: async () => ({ outcome: 'nothing-due', nextDueAt }) },
      })
      return pauses[0]
    }
    expect(await waitWith('2026-11-20T09:00:03.000Z')).toBe(3_000)
    expect(await waitWith('2026-11-20T09:15:00.000Z')).toBe(LONGEST_PAUSE)
    expect(await waitWith(null)).toBe(LONGEST_PAUSE)
  })

  test('a failed check is named by its id and the kind of problem, and the next one runs', async () => {
    const checked: string[] = []
    const { parts, reports } = prepareWorker(['one', 'two', 'three'], {
      check: async ({ jobId }) => {
        checked.push(jobId)
        if (jobId === 'one') return { outcome: 'problem', problem: 'unreachable' }
        if (jobId === 'two') throw new Error('When is the visit? mia@mail.example')
        return CHECKED
      },
    })
    await runWorker(parts)
    expect(checked).toEqual(['one', 'two', 'three'])
    expect(reports).toEqual(['The check one failed (unreachable)', 'The check two failed (unexpected)'])
  })

  test('a database that cannot be used is asked again after a minute', async () => {
    const { parts, reports, checked, stop, waitingJobs } = prepareWorker(['visit'])
    const pauses: number[] = []
    let isBroken = true
    await runWorker({
      ...parts,
      jobs: { ...parts.jobs, takeDueJob: async (time) => (isBroken ? failed : parts.jobs.takeDueJob(time)) },
      pause: async (milliseconds) => {
        pauses.push(milliseconds)
        isBroken = false
        if (waitingJobs.length === 0) stop.abort()
      },
    })
    expect(checked).toEqual(['visit'])
    expect(pauses.slice(0, 2)).toEqual([MILLISECONDS_PER_MINUTE, MILLISECONDS_PER_MINUTE])
    expect(new Set(reports)).toEqual(new Set(['The next check could not be read (The disk is full)']))
  })
})

describe('when the worker is told to stop', () => {
  test('the running checks learn it, so nobody waits for Google', async () => {
    const { parts, stop, reports } = prepareWorker(['one', 'two'], {
      check: (_job, signal) =>
        new Promise((resolve) => signal.addEventListener('abort', () => resolve({ outcome: 'interrupted' }))),
    })
    const worker = runWorker(parts)
    await wait(5)
    stop.abort()
    await worker
    expect(reports).toEqual([])
  })

  test('it finishes the running checks and starts no new one', async () => {
    const { running, check } = holdChecks()
    const { parts, stop, waitingJobs } = prepareWorker(['one', 'two', 'three'], { check })
    let hasEnded = false
    const worker = runWorker(parts).then(() => {
      hasEnded = true
    })
    await wait(5)
    stop.abort()
    running[0]?.finish()
    await wait(5)
    expect(hasEnded).toBe(false)
    running[1]?.finish()
    await worker
    expect(running).toHaveLength(2)
    expect(waitingJobs).toHaveLength(1)
  })

  test('it does not wait for the end of a pause', async () => {
    const { parts, stop } = prepareWorker([], {
      longestPause: MILLISECONDS_PER_MINUTE,
      pause: (milliseconds, signal) => wait(milliseconds, undefined, { signal }),
    })
    const worker = runWorker(parts)
    await wait(5)
    stop.abort()
    await expect(worker).resolves.toBeUndefined()
  })

  test('it ends also when the database cannot be used', async () => {
    const { parts, stop, reports } = prepareWorker([], { pause: () => wait(1) })
    const jobs = { ...parts.jobs, readPeopleWithoutJob: async () => failed, takeDueJob: async () => failed }
    const worker = runWorker({ ...parts, jobs })
    await wait(5)
    stop.abort()
    await worker
    const reportsAtTheEnd = reports.length
    await wait(5)
    expect(reports).toHaveLength(reportsAtTheEnd)
  })

  test('before it started, it does nothing', async () => {
    const { parts, stop, waitingJobs, pauses } = prepareWorker(['one'])
    stop.abort()
    await runWorker(parts)
    expect(waitingJobs).toHaveLength(1)
    expect(pauses).toEqual([])
  })
})

test('a worker that breaks ends completely, also its other half, before anybody starts it again', async () => {
  let isOtherCheckRunning = false
  const { parts } = prepareWorker(['long'], {
    check: (_job, signal) =>
      new Promise((resolve) => {
        isOtherCheckRunning = true
        signal.addEventListener('abort', () => {
          isOtherCheckRunning = false
          resolve({ outcome: 'interrupted' })
        })
      }),
    pause: () => Promise.reject(new Error('No timer')),
  })
  await expect(runWorker(parts)).rejects.toThrow('No timer')
  expect(isOtherCheckRunning).toBe(false)
})

test('a pause that fails for another reason ends the worker instead of asking the database without a break', async () => {
  const { parts } = prepareWorker([], { pause: () => Promise.reject(new Error('No timer')) })
  await expect(runWorker(parts)).rejects.toThrow('No timer')
})

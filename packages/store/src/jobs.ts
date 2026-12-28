import type { Failure } from '@open-requests/core/commandResult'
import type { Thread } from '@open-requests/core/mail'
import type { PlanAfterProblem, ProblemOfCheck } from '@open-requests/core/mailboxCheck'
import type { FetchOfPerson } from '@open-requests/core/people'
import type { Saved } from './store.ts'

export type TakenJob = { jobId: string; personId: string; tries: number; lockedUntil: string }

export type CheckedMail = {
  threads: Thread[]
  lastFetch: FetchOfPerson
  historyId: string | null
  labelId: string | null
  isFullFetch: boolean
}

export type JobLost = { outcome: 'job-lost' }

export type NothingDue = { outcome: 'nothing-due'; nextDueAt: string | null }

export type Jobs = {
  planJob: (personId: string, plan: { dueAt: string; isAskedByPerson: boolean }) => Promise<Saved | Failure>
  readPeopleWithoutJob: (visitedSince: string) => Promise<{ outcome: 'read'; personIds: string[] } | Failure>
  takeDueJob: (now: string) => Promise<{ outcome: 'taken'; job: TakenJob } | NothingDue | Failure>
  finishJob: (
    job: TakenJob,
    end: { nextDueAt: string | null; mail: CheckedMail | null },
  ) => Promise<Saved | JobLost | Failure>
  failJob: (
    job: TakenJob,
    end: { problem: ProblemOfCheck; tries: PlanAfterProblem['tries']; nextDueAt: string | null },
  ) => Promise<Saved | JobLost | Failure>
}

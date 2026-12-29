import type { Failure } from '@open-requests/core/commandResult'
import type { Thread } from '@open-requests/core/mail'
import type { JobState, PlanAfterProblem, ProblemOfCheck } from '@open-requests/core/mailboxCheck'
import type { NextDue, SignOfLife } from '@open-requests/core/health'
import type { FetchOfPerson } from '@open-requests/core/people'
import type { Saved } from './store.ts'

export type TakenJob = {
  jobId: string
  personId: string
  tries: number
  lockedUntil: string
  wasAskedByPerson: boolean
}

export type CheckedMail = {
  threads: Thread[]
  lastEmailAtOf: Record<string, string>
  lastFetch: FetchOfPerson
  historyId: string | null
  isFullFetch: boolean
}

export type JobLost = { outcome: 'job-lost' }

export type NothingDue = { outcome: 'nothing-due'; nextDueAt: string | null }

export type Jobs = {
  planJob: (personId: string, plan: { dueAt: string; isAskedByPerson: boolean }) => Promise<Saved | Failure>
  readJob: (personId: string) => Promise<{ outcome: 'read'; job: JobState } | { outcome: 'missing' } | Failure>
  readPeopleWithoutJob: (visitedSince: string) => Promise<{ outcome: 'read'; personIds: string[] } | Failure>
  takeDueJob: (time: {
    now: string
    lateSince: string
  }) => Promise<{ outcome: 'taken'; job: TakenJob } | NothingDue | Failure>
  readNextDue: () => Promise<NextDue | Failure>
  saveSignOfLife: (now: string) => Promise<Saved | Failure>
  readSignOfLife: () => Promise<SignOfLife | Failure>
  askForJob: (job: TakenJob) => Promise<{ outcome: 'held' } | JobLost | Failure>
  finishJob: (
    job: TakenJob,
    end: { nextDueAt: string | null; mail: CheckedMail | null },
  ) => Promise<Saved | JobLost | Failure>
  releaseJob: (job: TakenJob, end: { nextDueAt: string }) => Promise<Saved | JobLost | Failure>
  failJob: (
    job: TakenJob,
    end: { problem: ProblemOfCheck; tries: PlanAfterProblem['tries']; nextDueAt: string | null },
  ) => Promise<Saved | JobLost | Failure>
}

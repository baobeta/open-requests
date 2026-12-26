import { emptyRequest, newStudy } from './study'
import type { ClientRequest, Settings } from './types'

export const settings = (over: Partial<Settings> = {}): Settings => ({
  ...newStudy('2026-12-26').settings,
  ...over,
})

/** Answered the next day and in time: nothing is late. */
export const request = (over: Partial<ClientRequest> = {}): ClientRequest => ({
  ...emptyRequest('r1'),
  project: 'P1',
  title: 'Cost of the grid connection',
  askedBy: 'Client',
  channel: 'Email to you',
  received: '2026-10-05',
  firstReply: '2026-10-06',
  needed: '2026-10-16',
  fullAnswer: '2026-10-15',
  incompleteFile: 'No',
  ...over,
})

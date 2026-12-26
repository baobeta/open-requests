/** A calendar date as YYYY-MM-DD. An empty string means "not filled in". */
export type DateText = string

export const CAUSES = ['A', 'B', 'C', 'D1', 'D2', 'E', 'F'] as const
export type Cause = (typeof CAUSES)[number]

/**
 * D and F cannot explain a late first reply: she can always say what she is
 * waiting for and when she will report next.
 */
export const FIRST_REPLY_CAUSES = ['A', 'B', 'C', 'E'] as const satisfies readonly Cause[]
export type FirstReplyCause = (typeof FIRST_REPLY_CAUSES)[number]

export const ASKERS = ['Client', 'Grid company', 'Authority', 'Lender', 'Contractor', 'Other'] as const
export const CHANNELS = ['Email to you', 'Copied email', 'Shared mailbox', 'Web portal', 'Phone or meeting', 'Other'] as const
export const CONSEQUENCES = ['Nothing', 'Missed deadline', 'Extra cost', 'Complaint', 'Not known'] as const
export const YES_NO = ['Yes', 'No'] as const

export type Asker = (typeof ASKERS)[number]
export type Channel = (typeof CHANNELS)[number]
export type Consequence = (typeof CONSEQUENCES)[number]
export type YesNo = (typeof YES_NO)[number]

export interface ClientRequest {
  id: string
  project: string
  title: string
  askedBy: Asker | ''
  channel: Channel | ''
  received: DateText
  firstReply: DateText
  needed: DateText
  fullAnswer: DateText
  firstReplyCause: FirstReplyCause | ''
  fullAnswerCause: Cause | ''
  proof: string
  missingInput: string
  inputOwner: string
  inputAsked: DateText
  inputArrived: DateText
  clientTold: YesNo | ''
  incompleteFile: YesNo | ''
  consequence: Consequence | ''
}

export interface Settings {
  /** Requests without an answer are judged on this date. */
  checkDate: DateText
  /** A first reply is late after this many working days. */
  firstReplyLimit: number
  /** Fewest late cases before a main cause may be named. */
  minCases: number
  /** Stop when a smaller share of requests than this was late and caused harm. Null until agreed. */
  stopShare: number | null
  holidays: DateText[]
}

export interface Project {
  code: string
  kind: string
  size: string
}

export interface Study {
  version: 1
  settings: Settings
  projects: Project[]
  requests: ClientRequest[]
}

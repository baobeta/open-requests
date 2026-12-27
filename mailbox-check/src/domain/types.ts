export type DateText = string

export const CAUSES = ['A', 'B', 'C', 'D1', 'D2', 'E', 'F'] as const
export type Cause = (typeof CAUSES)[number]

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
  checkDate: DateText
  firstReplyLimit: number
  minCases: number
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

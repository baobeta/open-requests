import { judgeFirstReply, judgeFullAnswer } from './judge'
import { reviewRequest } from './review'
import { FIRST_REPLY_CAUSES, type Cause, type ClientRequest, type Study } from './types'

export const GROUPS = [
  { id: 'AB', causes: ['A', 'B'], label: 'Not seen or not recognised', decision: 'Use an existing list. Build only if the trials miss real requests.' },
  { id: 'C', causes: ['C'], label: 'Forgotten', decision: 'Use Outlook reminders or a cheap tool. Do not build.' },
  { id: 'D1', causes: ['D1'], label: 'Input missing from an outside party', decision: 'Try an existing tracker. Build only if linking the input to the blocked question is what matters.' },
  { id: 'D2', causes: ['D2'], label: 'Input missing from a colleague', decision: 'Fix it inside the firm first, such as with a shared list and a weekly call.' },
  { id: 'E', causes: ['E'], label: 'No time', decision: 'Do not build an email tool. A list alone would not add time.' },
  { id: 'F', causes: ['F'], label: 'Partly answered', decision: 'Look closer. This is the least served cause.' },
] as const satisfies readonly { id: string; causes: readonly Cause[]; label: string; decision: string }[]

export type GroupId = (typeof GROUPS)[number]['id']

export type Verdict =
  | { kind: 'unfinished'; count: number }
  | { kind: 'too-few'; cases: number; needed: number }
  | { kind: 'unclear' }
  | { kind: 'main'; group: GroupId }

export interface Measure {
  label: string
  eligibleGroups: readonly GroupId[]
  cases: number
  counts: Record<GroupId, number>
  verdict: Verdict
}

export interface Overview {
  total: number
  unfinished: number
  lateFirst: number
  judgedFirst: number
  lateFull: number
  judgedFull: number
  noDate: number
  lateHarmful: number
  lateWithUnknownHarm: number
  incompleteFiles: number
  incompleteHarmful: number
}

export type WorthIt = 'no-limit' | 'unfinished' | 'too-few' | 'stop' | 'continue'

export interface Results {
  overview: Overview
  measures: Measure[]
  worthIt: WorthIt
}

export function wilsonLowerBound(hits: number, total: number): number {
  if (total === 0) return 0
  const z = 1.96
  const share = hits / total
  const spread = z * Math.sqrt((share * (1 - share)) / total + z ** 2 / (4 * total ** 2))
  return (share + z ** 2 / (2 * total) - spread) / (1 + z ** 2 / total)
}

const isHarmful = ({ consequence }: ClientRequest) =>
  consequence === 'Missed deadline' || consequence === 'Extra cost' || consequence === 'Complaint'

export function summarise({ requests, settings }: Study): Results {
  const rows = requests.map((request) => ({
    request,
    first: judgeFirstReply(request, settings).status,
    full: judgeFullAnswer(request, settings),
    harmful: isHarmful(request),
    unfinished: reviewRequest(request, settings).nextRequiredField !== null,
  }))
  type Row = (typeof rows)[number]
  const count = (test: (row: Row) => boolean) => rows.filter(test).length
  const judged = (status: string) => status === 'late' || status === 'on-time'
  const lateFirst = (row: Row) => row.first === 'late'
  const lateFull = (row: Row) => row.full === 'late'

  const overview: Overview = {
    total: rows.length,
    unfinished: count((row) => row.unfinished),
    lateFirst: count(lateFirst),
    judgedFirst: count((row) => judged(row.first)),
    lateFull: count(lateFull),
    judgedFull: count((row) => judged(row.full)),
    noDate: count((row) => row.full === 'no-date'),
    lateHarmful: count((row) => row.harmful && (lateFirst(row) || lateFull(row))),
    lateWithUnknownHarm: count((row) => row.request.consequence === 'Not known' && (lateFirst(row) || lateFull(row))),
    incompleteFiles: count((row) => row.request.incompleteFile === 'Yes'),
    incompleteHarmful: count((row) => row.request.incompleteFile === 'Yes' && row.harmful),
  }

  const allGroups = GROUPS.map((group) => group.id)
  const firstReplyGroups = GROUPS.filter((group) => group.causes.some((cause) => (FIRST_REPLY_CAUSES as readonly Cause[]).includes(cause))).map((group) => group.id)
  const measure = (label: string, eligibleGroups: readonly GroupId[], included: (row: Row) => boolean, causeOf: (request: ClientRequest) => Cause | ''): Measure => {
    const causes = rows.filter(included).map((row) => causeOf(row.request)).filter((cause) => cause !== '')
    const counts = Object.fromEntries(
      GROUPS.map((group) => [group.id, causes.filter((cause) => (group.causes as readonly Cause[]).includes(cause)).length]),
    ) as Record<GroupId, number>
    return { label, eligibleGroups, cases: causes.length, counts, verdict: decide(counts, causes.length, overview.unfinished, settings.minCases) }
  }
  const fullCause = (request: ClientRequest) => request.fullAnswerCause
  const firstCause = (request: ClientRequest) => request.firstReplyCause

  return {
    overview,
    measures: [
      measure('Late full answers that caused harm', allGroups, (row) => lateFull(row) && row.harmful, fullCause),
      measure('Late first replies that caused harm', firstReplyGroups, (row) => lateFirst(row) && row.harmful, firstCause),
      measure('All late full answers', allGroups, lateFull, fullCause),
      measure('All late first replies', firstReplyGroups, lateFirst, firstCause),
    ],
    worthIt: worthWorkingOn(overview, settings.stopShare, settings.minCases),
  }
}

function decide(counts: Record<GroupId, number>, cases: number, unfinished: number, needed: number): Verdict {
  if (unfinished > 0) return { kind: 'unfinished', count: unfinished }
  if (cases === 0 || cases < needed) return { kind: 'too-few', cases, needed }
  const main = GROUPS.find((group) => wilsonLowerBound(counts[group.id], cases) > 0.5)
  return main ? { kind: 'main', group: main.id } : { kind: 'unclear' }
}

function worthWorkingOn(overview: Overview, stopShare: number | null, minRequests: number): WorthIt {
  if (stopShare === null) return 'no-limit'
  if (overview.unfinished > 0) return 'unfinished'
  if (overview.total === 0 || overview.total < minRequests) return 'too-few'
  return overview.lateHarmful / overview.total < stopShare ? 'stop' : 'continue'
}

export function describeVerdict(verdict: Verdict): string {
  switch (verdict.kind) {
    case 'unfinished':
      return `Finish ${verdict.count} ${verdict.count === 1 ? 'request' : 'requests'} first`
    case 'too-few':
      return `Too few cases: ${verdict.cases} of ${verdict.needed}`
    case 'unclear':
      return 'No clear main cause'
    case 'main':
      return `Main cause: ${GROUPS.find((group) => group.id === verdict.group)!.label.toLowerCase()}`
  }
}

export const WORTH_IT_TEXT: Record<WorthIt, string> = {
  'no-limit': 'Agree a stop limit in Set up before you read this',
  unfinished: 'Finish all requests first',
  'too-few': 'Too few requests to judge',
  stop: 'Stop, and return to the November problem',
  continue: 'Continue',
}

export function resultsAsShareableCounts({ overview: o, measures, worthIt }: Results): string {
  return [
    'Mailbox check: counts only',
    '',
    `Requests: ${o.total} (${o.unfinished} unfinished)`,
    `Late first replies: ${o.lateFirst} of ${o.judgedFirst}`,
    `Late full answers: ${o.lateFull} of ${o.judgedFull} (${o.noDate} more had no date to judge)`,
    `Late requests that caused harm: ${o.lateHarmful} (${o.lateWithUnknownHarm} more not known)`,
    `Requests to fix something already sent: ${o.incompleteFiles} (${o.incompleteHarmful} caused harm)`,
    `Worth working on: ${WORTH_IT_TEXT[worthIt]}`,
    ...measures.flatMap((m) => [
      '',
      `${m.label} (${m.cases}): ${describeVerdict(m.verdict)}`,
      ...GROUPS.filter((group) => m.counts[group.id] > 0).map((group) => `- ${group.label}: ${m.counts[group.id]}`),
    ]),
  ].join('\n')
}

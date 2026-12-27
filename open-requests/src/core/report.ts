import type { Case } from './case.ts'
import type { OpenList } from './list.ts'
import { reasonsGateFails, type Score, type ScoredQuestion } from './score.ts'

type Rounding = (value: number) => number

const asPercent = (part: number, whole: number, round: Rounding): string =>
  whole === 0 ? 'none' : `${round((100 * part) / whole)}%`

const describeQuestions = (label: string, questions: ScoredQuestion[]): string[] =>
  questions.map(({ caseId, kind, quote }) => `  ${label} ${caseId} (${kind}): "${quote}"`)

export const reportScore = (score: Score): string => {
  const { open, caught, listed, misses, falseAlarms, failed } = score
  const reasons = reasonsGateFails(score)
  return [
    `Open questions caught: ${caught} of ${open} (${asPercent(caught, open, Math.floor)})`,
    `False alarms: ${falseAlarms.length} of ${listed} listed (${asPercent(falseAlarms.length, listed, Math.ceil)})`,
    ...describeQuestions('Missed', misses),
    ...describeQuestions('False alarm', falseAlarms),
    ...failed.map(({ caseId, reason }) => `  Not checked ${caseId}: ${reason}`),
    reasons.length === 0 ? 'Gate: PASSED' : `Gate: FAILED, because ${reasons.join('; ')}`,
  ].join('\n')
}

export const reportList = ({ items, notChecked }: OpenList): string => {
  const projects = [...new Set(items.map(({ project }) => project))]
  const sections = projects.map((project) =>
    [
      project,
      ...items
        .filter((item) => item.project === project)
        .map(({ daysWaiting, askedBy, quote, needsPersonToCheck }) => {
          const mark = needsPersonToCheck ? ' [check this]' : ''
          return `  ${String(daysWaiting).padStart(3)} days  ${askedBy}: "${quote}"${mark}`
        }),
    ].join('\n'),
  )
  return [...sections, ...notChecked.map(({ subject, reason }) => `Not checked: ${subject} (${reason})`)].join('\n\n')
}

export const reportCase = ({ id, kind, thread, expected }: Case): string =>
  [
    `## ${id} (${kind}): ${thread.emails[0]?.subject}`,
    ...thread.emails.flatMap(({ from, to, cc, sentAt, body }) => {
      const receivers = to.map(({ name }) => name).join(', ')
      const copied = cc.length > 0 ? `, copied: ${cc.map(({ name }) => name).join(', ')}` : ''
      return [`**${from.name}** to ${receivers}${copied}, ${sentAt.slice(0, 10)}`, body.replace(/^/gm, '> ')]
    }),
    expected.length === 0
      ? '- Expected: nothing to list'
      : expected.map(({ status, quote }) => `- Expected ${status}: "${quote}"`).join('\n'),
  ].join('\n\n')

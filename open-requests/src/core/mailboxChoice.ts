import type { Failure } from './commandResult.ts'
import { describeUnknownFinder, readFinderChoice } from './finder.ts'

export type MailboxKind = 'invented' | 'fetched'

export type MailboxWish = { mailbox: string; finder?: string | undefined }

export type MailboxChoice = { outcome: 'chosen'; mailbox: MailboxKind; finder: string } | Failure

export const DEFAULT_MAILBOX: MailboxKind = 'invented'

const FREE_FINDER_FOR_FETCHED_MAIL = 'rules'

export const chooseMailbox = (
  { mailbox, finder: wishedFinder }: MailboxWish,
  finderForInventedMail: string,
): MailboxChoice => {
  if (mailbox !== 'invented' && mailbox !== 'fetched') {
    return { outcome: 'failed', reason: `Unknown mailbox: ${mailbox}. Use invented or fetched` }
  }
  const finder = wishedFinder ?? (mailbox === 'fetched' ? FREE_FINDER_FOR_FETCHED_MAIL : finderForInventedMail)
  const choice = readFinderChoice(finder)
  if (choice.kind === 'unknown') return { outcome: 'failed', reason: describeUnknownFinder(choice) }
  return mailbox === 'fetched' && choice.kind === 'prepared'
    ? {
        outcome: 'failed',
        reason: `The finder prepared only knows the invented emails. For fetched emails use --finder ${FREE_FINDER_FOR_FETCHED_MAIL}, which is free`,
      }
    : { outcome: 'chosen', mailbox, finder }
}

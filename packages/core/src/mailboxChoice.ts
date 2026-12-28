import type { Failure } from './commandResult.ts'
import { describeUnknownFinder, readFinderChoice, type FinderChoice } from './finder.ts'

export type MailboxKind = 'invented' | 'gmail'

export type MailboxWish = { mailbox: string; finder?: string | undefined }

export type MailboxChoice = { outcome: 'chosen'; mailbox: MailboxKind; finder: string } | Failure

const MAILBOX_KINDS: readonly string[] = ['invented', 'gmail'] satisfies MailboxKind[]

export const DEFAULT_MAILBOX: MailboxKind = 'invented'

export const FREE_FINDER = 'rules'

export const GMAIL_NEEDS_SIGN_IN: Failure = {
  outcome: 'failed',
  reason: 'The mailbox gmail needs a sign-in in the page. This command cannot open it',
}

const isMailboxKind = (mailbox: string): mailbox is MailboxKind => MAILBOX_KINDS.includes(mailbox)

const findProblemOfFinder = (mailbox: MailboxKind, finderKind: FinderChoice['kind']): string | null => {
  if (mailbox === 'gmail' && finderKind !== FREE_FINDER)
    return `The emails of several people can only be checked with --finder ${FREE_FINDER}, which is free`
  return null
}

export const chooseMailbox = (
  { mailbox, finder: wishedFinder }: MailboxWish,
  finderForInventedMail: string,
): MailboxChoice => {
  if (!isMailboxKind(mailbox))
    return { outcome: 'failed', reason: `Unknown mailbox: ${mailbox}. Use invented or gmail` }
  const finder = wishedFinder ?? (mailbox === 'invented' ? finderForInventedMail : FREE_FINDER)
  const choice = readFinderChoice(finder)
  if (choice.kind === 'unknown') return { outcome: 'failed', reason: describeUnknownFinder(choice) }
  const problem = findProblemOfFinder(mailbox, choice.kind)
  return problem === null ? { outcome: 'chosen', mailbox, finder } : { outcome: 'failed', reason: problem }
}

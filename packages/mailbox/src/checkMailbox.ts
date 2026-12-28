import type { TokensUsed } from '@open-requests/core/aiSpending'
import type { Failure } from '@open-requests/core/commandResult'
import { describeUnknownFinder, readFinderChoice } from '@open-requests/core/finder'
import { buildPageList, type PageList } from '@open-requests/core/pageList'
import { checkOnlyNewThreads, type StorageParts } from './checkOnlyNewThreads.ts'
import { createFinder } from './finders.ts'
import type { Mailbox } from './mailbox.ts'

export type CheckParts = StorageParts & { makeFinder?: typeof createFinder }

export const checkMailbox = async (
  { name: mailboxName, ownMail, projects, readNow, readThreads }: Mailbox,
  finderName: string,
  { makeFinder = createFinder, ...storage }: CheckParts,
): Promise<{ outcome: 'checked'; list: PageList } | Failure> => {
  const { log } = storage
  const finder = readFinderChoice(finderName)
  if (finder.kind === 'unknown') return { outcome: 'failed', reason: describeUnknownFinder(finder) }
  const tokens: TokensUsed = { input: 0, output: 0 }
  const findQuestions = makeFinder(finderName, ({ input, output }) => {
    tokens.input += input
    tokens.output += output
  })
  const threads = await readThreads()
  log(`Checking ${threads.length} threads of ${mailboxName}`)
  const checked = await checkOnlyNewThreads(threads, finder, findQuestions, storage)
  if (checked.outcome === 'failed') return checked
  const list = buildPageList(checked.results, { finder, mailboxName, ownMail, projects, now: readNow() })
  log(
    `Finder: ${list.finder.name}\nOpen questions: ${list.items.length}\nThreads not checked: ${list.notChecked.length}`,
  )
  if (finder.kind === 'claude') log(`Tokens: ${tokens.input} in, ${tokens.output} out`)
  return { outcome: 'checked', list }
}

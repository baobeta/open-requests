import { describeUnknownFinder, readFinderChoice } from '@open-requests/core/finder'
import { buildPageList, type PageList } from '@open-requests/core/pageList'
import { checkThreads } from './checkThreads.ts'
import { createFinder, type TokensUsed } from './finders.ts'
import type { Mailbox } from './mailbox.ts'

export const checkMailbox = async (
  { name: mailboxName, isOwnMail, projects, readNow, readThreads }: Mailbox,
  finderName: string,
  log: (message: string) => void,
): Promise<PageList> => {
  const finder = readFinderChoice(finderName)
  if (finder.kind === 'unknown') throw new Error(describeUnknownFinder(finder))
  const tokens: TokensUsed = { input: 0, output: 0 }
  const findQuestions = createFinder(finderName, ({ input, output }) => {
    tokens.input += input
    tokens.output += output
  })
  const threads = await readThreads()
  log(`Checking ${threads.length} threads of ${mailboxName}`)
  const results = await checkThreads(threads, findQuestions)
  const list = buildPageList(results, { finder, mailboxName, isOwnMail, projects, now: readNow() })
  log(
    `Finder: ${list.finder.name}\nOpen questions: ${list.items.length}\nThreads not checked: ${list.notChecked.length}`,
  )
  if (finder.kind === 'claude') log(`Tokens: ${tokens.input} in, ${tokens.output} out`)
  return list
}

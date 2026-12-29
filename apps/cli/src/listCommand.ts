import { parseArgs } from 'node:util'
import type { CommandResult } from '@open-requests/core/commandResult'
import { describeUnknownFinder, readFinderChoice } from '@open-requests/core/finder'
import { buildList } from '@open-requests/core/list'
import { chooseMailbox, DEFAULT_MAILBOX } from '@open-requests/core/mailboxChoice'
import { reportList } from '@open-requests/core/report'
import { checkOnlyNewThreads } from '@open-requests/mailbox/checkOnlyNewThreads'
import { runCommand } from './commandOutput.ts'
import { openMailbox } from '@open-requests/mailbox/mailbox'
import { createFinder } from '@open-requests/mailbox/finders'
import { openStore } from '@open-requests/store/openStore'

await runCommand(async (): Promise<CommandResult> => {
  const { values } = parseArgs({
    options: { mailbox: { type: 'string', default: DEFAULT_MAILBOX }, finder: { type: 'string' } },
  })
  const choice = chooseMailbox(values, 'rules')
  if (choice.outcome === 'failed') return choice
  const finder = readFinderChoice(choice.finder)
  if (finder.kind === 'unknown') return { outcome: 'failed', reason: describeUnknownFinder(finder) }
  const opened = openMailbox(choice.mailbox)
  if (opened.outcome === 'failed') return opened
  const storage = await openStore(process.env, choice.mailbox)
  if (storage.outcome === 'failed') return storage
  const { store } = storage
  const { projects, readNow, readThreads } = opened.mailbox
  const findQuestions = createFinder(choice.finder, () => {})
  const checked = await checkOnlyNewThreads(await readThreads(), finder, findQuestions, {
    store,
    readCurrentTime: () => new Date(),
    log: console.error,
    reportFailure: console.error,
  })
  await store.close()
  if (checked.outcome === 'failed') return checked
  return { outcome: 'done', text: reportList(buildList(checked.results, projects, readNow())) }
})

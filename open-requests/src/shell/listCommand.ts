import { parseArgs } from 'node:util'
import type { CommandResult } from '@open-requests/core/commandResult'
import { buildList } from '@open-requests/core/list'
import { chooseMailbox, DEFAULT_MAILBOX } from '@open-requests/core/mailboxChoice'
import { reportList } from '@open-requests/core/report'
import { checkThreads } from './checkThreads.ts'
import { runCommand } from './commandOutput.ts'
import { openMailbox } from './fetchedMailbox.ts'
import { createFinder } from './finders.ts'

await runCommand(async (): Promise<CommandResult> => {
  const { values } = parseArgs({
    options: { mailbox: { type: 'string', default: DEFAULT_MAILBOX }, finder: { type: 'string' } },
  })
  const choice = chooseMailbox(values, 'rules')
  if (choice.outcome === 'failed') return choice
  const opened = await openMailbox(choice.mailbox)
  if (opened.outcome === 'failed') return opened
  const { projects, readNow, readThreads } = opened.mailbox
  const results = await checkThreads(await readThreads(), createFinder(choice.finder, () => {}))
  return { outcome: 'done', text: reportList(buildList(results, projects, readNow())) }
})

import { parseArgs } from 'node:util'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { chooseMailbox, DEFAULT_MAILBOX } from '@open-requests/core/mailboxChoice'
import { checkMailbox } from '@open-requests/mailbox/checkMailbox'
import { openMailbox } from '@open-requests/mailbox/mailbox'
import { createRequestServer } from '@open-requests/agent/mcpServer'
import { openStore } from '@open-requests/store/openStore'

const log = (message: string): void => console.error(message)

try {
  const { values } = parseArgs({
    options: { mailbox: { type: 'string', default: DEFAULT_MAILBOX }, finder: { type: 'string' } },
  })
  const choice = chooseMailbox(values, 'prepared')
  if (choice.outcome === 'failed') throw new Error(choice.reason)
  const opened = openMailbox(choice.mailbox)
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  const storage = await openStore(process.env, choice.mailbox)
  if (storage.outcome === 'failed') throw new Error(storage.reason)
  const { store } = storage
  const readCurrentTime = (): Date => new Date()
  const checked = await checkMailbox(opened.mailbox, choice.finder, { store, readCurrentTime, log, reportFailure: log })
  if (checked.outcome === 'failed') throw new Error(checked.reason)
  const { files, contacts, roles } = opened.mailbox
  const server = createRequestServer({
    requests: checked.list,
    drafts: store,
    files,
    contacts,
    roles,
    readCurrentTime,
  })
  await server.connect(new StdioServerTransport())
  log('The MCP server for open requests is ready')
} catch (error) {
  log(`The MCP server could not start: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}

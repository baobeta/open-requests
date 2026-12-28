import { parseArgs } from 'node:util'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { chooseMailbox, DEFAULT_MAILBOX } from '@open-requests/core/mailboxChoice'
import { checkMailbox } from '@open-requests/mailbox/checkMailbox'
import { createDraftStore, DRAFTS_FILE } from '@open-requests/files/draftStore'
import { openMailbox } from '@open-requests/mailbox/fetchedMailbox'
import { createRequestServer } from '@open-requests/agent/mcpServer'

const log = (message: string): void => console.error(message)

try {
  const { values } = parseArgs({
    options: { mailbox: { type: 'string', default: DEFAULT_MAILBOX }, finder: { type: 'string' } },
  })
  const choice = chooseMailbox(values, 'prepared')
  if (choice.outcome === 'failed') throw new Error(choice.reason)
  const opened = await openMailbox(choice.mailbox)
  if (opened.outcome === 'failed') throw new Error(opened.reason)
  const requests = await checkMailbox(opened.mailbox, choice.finder, log)
  const { files, contacts, roles } = opened.mailbox
  const server = createRequestServer({ requests, drafts: createDraftStore(DRAFTS_FILE), files, contacts, roles })
  await server.connect(new StdioServerTransport())
  log('The MCP server for open requests is ready')
} catch (error) {
  log(`The MCP server could not start: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}

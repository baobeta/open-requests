import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { checkMailbox } from './checkMailbox.ts'
import { createDraftStore } from './draftStore.ts'
import { inventedMailbox } from './mailbox.ts'
import { createRequestServer } from './mcpServer.ts'

const DRAFTS_FILE = fileURLToPath(new URL('../../drafts/drafts.json', import.meta.url))

const log = (message: string): void => console.error(message)

try {
  const { values } = parseArgs({ options: { finder: { type: 'string', default: 'prepared' } } })
  const requests = await checkMailbox(inventedMailbox, values.finder, log)
  const { files, contacts } = inventedMailbox
  const server = createRequestServer({ requests, drafts: createDraftStore(DRAFTS_FILE), files, contacts })
  await server.connect(new StdioServerTransport())
  log('The MCP server for open requests is ready')
} catch (error) {
  log(`The MCP server could not start: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}

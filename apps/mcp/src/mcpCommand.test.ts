import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, expect, test } from 'vite-plus/test'
import { practiceCases } from '@open-requests/cases/practice'

const COMMAND = 'src/mcpCommand.ts'

const LONGEST_TEST_IN_MILLISECONDS = 60_000

let directory = ''
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'open-requests-mcp-'))
})
afterEach(() => rm(directory, { recursive: true, force: true }))

const startCommand = async (...options: string[]) => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [COMMAND, ...options],
    env: { ...getDefaultEnvironment(), DATABASE_URL: pathToFileURL(join(directory, 'database')).href },
    stderr: 'pipe',
  })
  const logs: string[] = []
  transport.stderr?.on('data', (data: Buffer) => logs.push(data.toString()))
  const client = new Client({ name: 'test', version: '1' })
  const protocolErrors: Error[] = []
  client.onerror = (error) => protocolErrors.push(error)
  return { client, logs, protocolErrors, connecting: client.connect(transport) }
}

test('the command serves the invented requests and logs no email text', async () => {
  const { client, logs, protocolErrors, connecting } = await startCommand()
  await connecting
  const { content } = (await client.callTool({ name: 'list_open_requests' })) as CallToolResult
  await client.close()
  const [block] = content
  expect(JSON.parse(block?.type === 'text' ? block.text : '').requests.length).toBeGreaterThan(0)
  expect(protocolErrors).toEqual([])
  expect(logs.join('')).toContain('Prepared answers')
  const quotes = practiceCases.flatMap(({ expected }) => expected.map(({ quote }) => quote))
  expect(quotes.filter((quote) => logs.join('').includes(quote))).toEqual([])
})

type ListedRequest = { requestId: string; hasDraft: boolean }

const listRequests = async (client: Client): Promise<ListedRequest[]> => {
  const { content } = (await client.callTool({ name: 'list_open_requests' })) as CallToolResult
  const [block] = content
  return JSON.parse(block?.type === 'text' ? block.text : '').requests
}

test(
  'a draft is still there after a restart, and is saved while another command reads',
  async () => {
    const writer = await startCommand()
    const reader = await startCommand()
    await Promise.all([writer.connecting, reader.connecting])
    const [request] = await listRequests(writer.client)
    if (!request) throw new Error('There is no request')
    expect(await readdir(directory)).toEqual([])
    const draft = { nextStep: 'person', messages: [], sources: [], reason: 'It needs a decision' }
    const saved = await writer.client.callTool({
      name: 'save_draft',
      arguments: { requestId: request.requestId, ...draft },
    })
    expect(saved.isError ?? false).toBe(false)
    const requestsWithDraft = (await listRequests(reader.client)).filter(({ hasDraft }) => hasDraft)
    expect(requestsWithDraft.map(({ requestId }) => requestId)).toEqual([request.requestId])
    await Promise.all([writer.client.close(), reader.client.close()])
    const restarted = await startCommand()
    await restarted.connecting
    expect((await listRequests(restarted.client)).filter(({ hasDraft }) => hasDraft)).toHaveLength(1)
    await restarted.client.close()
  },
  LONGEST_TEST_IN_MILLISECONDS,
)

test('the command stops with a clear message for an unknown finder', async () => {
  const { logs, connecting } = await startCommand('--finder', 'magic')
  await expect(connecting).rejects.toThrow()
  expect(logs.join('')).toContain('Unknown finder: magic')
})

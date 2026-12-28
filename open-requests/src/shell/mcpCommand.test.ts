import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { expect, test } from 'vite-plus/test'
import { practiceCases } from '@open-requests/cases/practice'

const COMMAND = 'src/shell/mcpCommand.ts'

const startCommand = async (...options: string[]) => {
  const transport = new StdioClientTransport({ command: process.execPath, args: [COMMAND, ...options], stderr: 'pipe' })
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

test('the command stops with a clear message for an unknown finder', async () => {
  const { logs, connecting } = await startCommand('--finder', 'magic')
  await expect(connecting).rejects.toThrow()
  expect(logs.join('')).toContain('Unknown finder: magic')
})

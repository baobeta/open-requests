import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const INVENTED_KEY = 'invented-key'

type Reply = {
  type: 'message'
  role: 'assistant'
  stop_reason: string
  content: { type: 'text'; text: string }[]
  usage: { input_tokens?: number; output_tokens?: number }
}

type StreamEvent = { type: string } & Record<string, unknown>

type BrokenStream = {
  events: StreamEvent[]
  afterwards: 'end' | 'cut-connection' | 'silence' | 'only-signs-of-life'
  headers?: Record<string, string>
}

type Answer =
  | { status: number; body: object }
  | { page: string; headers?: Record<string, string> }
  | { reply: Reply }
  | BrokenStream
  | 'cut-connection'
  | 'silence'

export type FakeClaude = {
  behavior: { answer: Answer }
  askedCount: () => number
  readLastRequest: () => Record<string, unknown>
  readLastKey: () => string | undefined
  environment: Record<string, string>
  stopListening: () => Promise<void>
  close: () => Promise<void>
}

export const replyWith = (text: string, stopReason = 'end_turn'): { reply: Reply } => ({
  reply: {
    type: 'message',
    role: 'assistant',
    stop_reason: stopReason,
    content: [{ type: 'text', text }],
    usage: { input_tokens: 900, output_tokens: 80 },
  },
})

export const NO_QUESTIONS = replyWith('{"questions": []}')

export const SIGN_OF_LIFE: StreamEvent = { type: 'ping' }
const PAUSE_BETWEEN_SIGNS_OF_LIFE_IN_MILLISECONDS = 10
const TOKENS_WRITTEN_AT_THE_START = 1
const SOME_LETTERS = /.{1,5}/gs

export const listStreamEvents = ({ reply }: { reply: Reply }): StreamEvent[] => {
  const { content, usage, stop_reason } = reply
  const usageAtTheStart = { ...usage, output_tokens: TOKENS_WRITTEN_AT_THE_START }
  return [
    { type: 'message_start', message: { ...reply, content: [], stop_reason: null, usage: usageAtTheStart } },
    SIGN_OF_LIFE,
    ...content.flatMap(({ text }, index) => [
      { type: 'content_block_start', index, content_block: { type: 'text', text: '' } },
      ...(text.match(SOME_LETTERS) ?? []).map((piece) => ({
        type: 'content_block_delta',
        index,
        delta: { type: 'text_delta', text: piece },
      })),
      { type: 'content_block_stop', index },
    ]),
    { type: 'message_delta', delta: { stop_reason }, usage: { output_tokens: usage.output_tokens } },
    { type: 'message_stop' },
  ]
}

export const SECRET_WORDS = 'Secret words of the server'

const describeError = (type: string, message: string) => ({ type: 'error', error: { type, message } })

export const refuseWith = (status: number, message = SECRET_WORDS, type = 'invented_error'): Answer => ({
  status,
  body: describeError(type, message),
})

export const breakOffWith = (type: string): Answer => ({
  events: [...listStreamEvents(NO_QUESTIONS).slice(0, 1), describeError(type, SECRET_WORDS)],
  afterwards: 'end',
})

const writeEvent = (response: ServerResponse, event: StreamEvent): boolean =>
  response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`)

const stream = (response: ServerResponse, { events, afterwards, headers }: BrokenStream): void => {
  response.writeHead(200, { 'content-type': 'text/event-stream', ...headers })
  for (const event of events) writeEvent(response, event)
  if (afterwards === 'end') response.end()
  if (afterwards === 'cut-connection') response.write('', () => response.destroy())
  if (afterwards === 'only-signs-of-life') {
    const signs = setInterval(() => writeEvent(response, SIGN_OF_LIFE), PAUSE_BETWEEN_SIGNS_OF_LIFE_IN_MILLISECONDS)
    response.once('close', () => clearInterval(signs))
  }
}

const TRY_AGAIN_AT_ONCE = { 'retry-after-ms': '1' }

export const startFakeClaude = async (): Promise<FakeClaude> => {
  const folderWithoutLogin = await mkdtemp(join(tmpdir(), 'open-requests-no-login-'))
  const behavior: FakeClaude['behavior'] = { answer: NO_QUESTIONS }
  let askedCount = 0
  let lastRequest: Record<string, unknown> = {}
  let lastKey: string | undefined
  const server = createServer(async (request, response) => {
    const sent = await request.toArray()
    lastRequest = JSON.parse(Buffer.concat(sent).toString()) as Record<string, unknown>
    askedCount += 1
    lastKey = request.headers.authorization?.replace('Bearer ', '')
    const { answer } = behavior
    if (answer === 'cut-connection') {
      request.socket.destroy()
      return
    }
    if (answer === 'silence') return
    if ('events' in answer) return stream(response, answer)
    if ('page' in answer) {
      response.writeHead(200, { 'content-type': 'text/html', ...answer.headers })
      response.end(answer.page)
      return
    }
    if ('reply' in answer && lastRequest.stream === true)
      return stream(response, { events: listStreamEvents(answer), afterwards: 'end' })
    const { status, body } = 'reply' in answer ? { status: 200, body: answer.reply } : answer
    response.writeHead(status, { 'content-type': 'application/json', ...TRY_AGAIN_AT_ONCE })
    response.end(JSON.stringify(body))
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  const stopListening = async () => {
    if (!server.listening) return
    server.closeAllConnections()
    server.close()
    await once(server, 'close')
  }
  return {
    behavior,
    askedCount: () => askedCount,
    readLastRequest: () => lastRequest,
    readLastKey: () => lastKey,
    environment: {
      ANTHROPIC_API_KEY: INVENTED_KEY,
      ANTHROPIC_AUTH_TOKEN: '',
      ANTHROPIC_PROFILE: '',
      ANTHROPIC_LOG: '',
      ANTHROPIC_CONFIG_DIR: folderWithoutLogin,
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
    },
    stopListening,
    close: async () => {
      await stopListening()
      await rm(folderWithoutLogin, { recursive: true })
    },
  }
}

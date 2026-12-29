import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const INVENTED_KEY = 'invented-key'

type Answer = { status: number; body: object } | 'cut-connection'

export type FakeClaude = {
  behavior: { answer: Answer }
  askedCount: () => number
  environment: Record<string, string>
  stopListening: () => Promise<void>
  close: () => Promise<void>
}

export const NO_QUESTIONS: Answer = {
  status: 200,
  body: {
    type: 'message',
    role: 'assistant',
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: '{"questions": []}' }],
    usage: { input_tokens: 900, output_tokens: 80 },
  },
}

export const SECRET_WORDS = 'Secret words of the server'

export const refuseWith = (status: number, message = SECRET_WORDS): Answer => ({
  status,
  body: { type: 'error', error: { type: 'invented_error', message } },
})

const TRY_AGAIN_AT_ONCE = { 'retry-after-ms': '1' }

export const startFakeClaude = async (): Promise<FakeClaude> => {
  const folderWithoutLogin = await mkdtemp(join(tmpdir(), 'open-requests-no-login-'))
  const behavior: FakeClaude['behavior'] = { answer: NO_QUESTIONS }
  let askedCount = 0
  const server = createServer(async (request, response) => {
    await request.resume().toArray()
    askedCount += 1
    const { answer } = behavior
    if (answer === 'cut-connection') {
      request.socket.destroy()
      return
    }
    response.writeHead(answer.status, { 'content-type': 'application/json', ...TRY_AGAIN_AT_ONCE })
    response.end(JSON.stringify(answer.body))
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

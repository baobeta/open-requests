import { createServer, type AddressInfo, type Server, type Socket } from 'node:net'
import { afterEach, expect, test } from 'vite-plus/test'
import { openDatabase, type Database } from './openDatabase.ts'
import { createStore } from './postgresStore.ts'
import type { Store } from './store.ts'

const LENGTH_IN_BYTES = 4
const TYPE_IN_BYTES = 1
const SIMPLE_QUERY = 'Q'
const PREPARED_QUERY = 'P'
const END_OF_PREPARED_QUERY = 'S'
const MORE_THAN_ALL_CONNECTIONS = 12
const BEGIN = /\bbegin\b/

const writeMessage = (type: string, content: string | Buffer = ''): Buffer => {
  const body = Buffer.from(content)
  const length = Buffer.alloc(LENGTH_IN_BYTES)
  length.writeInt32BE(body.length + LENGTH_IN_BYTES)
  return Buffer.concat([Buffer.from(type), length, body])
}

const SIGNED_IN = writeMessage('R', Buffer.alloc(LENGTH_IN_BYTES))
const READY = writeMessage('Z', 'I')
const DONE = Buffer.concat([writeMessage('C', 'SELECT 0\0'), READY])
const PREPARED_DONE = Buffer.concat([writeMessage('1'), writeMessage('2'), writeMessage('n'), DONE])

type Message = { type: string; text: string }

const readMessages = (received: Buffer): { messages: Message[]; rest: Buffer } => {
  const messages: Message[] = []
  let rest = received
  while (rest.length >= TYPE_IN_BYTES + LENGTH_IN_BYTES) {
    const end = TYPE_IN_BYTES + rest.readInt32BE(TYPE_IN_BYTES)
    if (rest.length < end) break
    messages.push({
      type: rest.toString('latin1', 0, TYPE_IN_BYTES),
      text: rest.toString('utf8', TYPE_IN_BYTES + LENGTH_IN_BYTES, end),
    })
    rest = rest.subarray(end)
  }
  return { messages, rest }
}

type Behavior = { losesConnectionAt?: (text: string) => boolean; isSilentAt?: (text: string) => boolean }

const never = () => false

const talkLikePostgres = (socket: Socket, { losesConnectionAt = never, isSilentAt = never }: Behavior): void => {
  let isSignedIn = false
  let isSilent = false
  let unread: Buffer = Buffer.alloc(0)
  socket.on('error', () => {})
  socket.on('data', (part: Buffer) => {
    if (!isSignedIn) {
      isSignedIn = true
      socket.write(Buffer.concat([SIGNED_IN, READY]))
      return
    }
    const { messages, rest } = readMessages(Buffer.concat([unread, part]))
    unread = rest
    for (const { type, text } of messages) {
      const isQuery = type === SIMPLE_QUERY || type === PREPARED_QUERY
      if (isQuery && losesConnectionAt(text)) {
        socket.destroy()
        return
      }
      if (isQuery && isSilentAt(text)) isSilent = true
      if (isSilent) return
      if (type === SIMPLE_QUERY) socket.write(DONE)
      if (type === END_OF_PREPARED_QUERY) socket.write(PREPARED_DONE)
    }
  })
}

let server: Server
let database: Database
let store: Store

const openServer = async (behavior: Behavior): Promise<void> => {
  server = createServer((socket) => talkLikePostgres(socket, behavior))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const address = `postgres://mia@127.0.0.1:${port}/requests`
  database = openDatabase({ outcome: 'chosen', kind: 'postgres', address }, { longestWaitForAnswer: 100 })
  store = createStore(database, 'some-mailbox')
}

afterEach(async () => {
  await database.close()
  server.close()
})

const saveNothing = () => store.saveThreads([], '2026-11-12T09:00:00.000Z')

test('a connection that is lost while the database is opened is a failure, and the program goes on', async () => {
  await openServer({ losesConnectionAt: (text) => BEGIN.test(text) })
  expect(await saveNothing()).toEqual({
    outcome: 'failed',
    reason: expect.stringContaining('The database could not be opened'),
  })
})

test('a connection that is lost while something is saved is a failure, and the program goes on', async () => {
  let beginCount = 0
  await openServer({ losesConnectionAt: (text) => BEGIN.test(text) && (beginCount += 1) > 1 })
  expect(await saveNothing()).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table thread') })
})

test('the database works again after more lost connections than it may have open at once', async () => {
  let beginCount = 0
  await openServer({
    losesConnectionAt: (text) => BEGIN.test(text) && (beginCount += 1) > 1 && beginCount <= MORE_THAN_ALL_CONNECTIONS,
  })
  const outcomes = []
  for (let index = 0; index < MORE_THAN_ALL_CONNECTIONS; index += 1) outcomes.push((await saveNothing()).outcome)
  expect(outcomes).toEqual([...Array.from({ length: MORE_THAN_ALL_CONNECTIONS - 1 }, () => 'failed'), 'saved'])
})

test.each([
  ['a change starts', BEGIN],
  ['a change is half done', /from "thread"/],
])('a database that does not answer any more when %s is a failure, and works again later', async (_name, moment) => {
  let isFrozen = false
  await openServer({ isSilentAt: (text) => isFrozen && moment.test(text) })
  expect((await saveNothing()).outcome).toBe('saved')
  isFrozen = true
  expect(await saveNothing()).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table thread') })
  isFrozen = false
  expect((await saveNothing()).outcome).toBe('saved')
})

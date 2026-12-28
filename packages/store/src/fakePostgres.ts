import { once } from 'node:events'
import { createServer, type AddressInfo, type Socket } from 'node:net'

const LENGTH_IN_BYTES = 4
const TYPE_IN_BYTES = 1
const COUNT_IN_BYTES = 2
const SIMPLE_QUERY = 'Q'
const PREPARED_QUERY = 'P'
const END_OF_PREPARED_QUERY = 'S'
const LAST_MIGRATION = /__drizzle_migrations/
const TYPE_OF_BIG_NUMBERS = 20
const LENGTH_OF_BIG_NUMBERS = 8
const ONE_COLUMN = 1
const LOCAL_ADDRESS = '127.0.0.1'

export type FakePostgresBehavior = {
  lastMigration: number
  losesConnectionAt?: (text: string) => boolean
  isSilentAt?: (text: string) => boolean
}

export type FakePostgres = { address: string; close: () => void }

const writeMessage = (type: string, content: string | Buffer = ''): Buffer => {
  const body = Buffer.from(content)
  const length = Buffer.alloc(LENGTH_IN_BYTES)
  length.writeInt32BE(body.length + LENGTH_IN_BYTES)
  return Buffer.concat([Buffer.from(type), length, body])
}

const writeNumbers = (...numbers: [number, 2 | 4][]): Buffer =>
  Buffer.concat(
    numbers.map(([number, length]) => {
      const written = Buffer.alloc(length)
      written.writeIntBE(number, 0, length)
      return written
    }),
  )

const SIGNED_IN = writeMessage('R', Buffer.alloc(LENGTH_IN_BYTES))
const READY = writeMessage('Z', 'I')
const DONE = Buffer.concat([writeMessage('C', 'SELECT 0\0'), READY])
const PREPARED_DONE = Buffer.concat([writeMessage('1'), writeMessage('2'), writeMessage('n'), DONE])

const writeNumberRow = (number: number): Buffer => {
  const text = Buffer.from(String(number))
  const column = Buffer.concat([
    writeNumbers([ONE_COLUMN, COUNT_IN_BYTES]),
    Buffer.from('max\0'),
    writeNumbers([0, 4], [0, 2], [TYPE_OF_BIG_NUMBERS, 4], [LENGTH_OF_BIG_NUMBERS, 2], [-1, 4], [0, 2]),
  ])
  const row = Buffer.concat([writeNumbers([ONE_COLUMN, COUNT_IN_BYTES], [text.length, LENGTH_IN_BYTES]), text])
  return Buffer.concat([writeMessage('T', column), writeMessage('D', row), writeMessage('C', 'SELECT 1\0'), READY])
}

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

const never = () => false

const talkLikePostgres = (socket: Socket, behavior: FakePostgresBehavior): void => {
  const { losesConnectionAt = never, isSilentAt = never } = behavior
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
      if (type === SIMPLE_QUERY) socket.write(LAST_MIGRATION.test(text) ? writeNumberRow(behavior.lastMigration) : DONE)
      if (type === END_OF_PREPARED_QUERY) socket.write(PREPARED_DONE)
    }
  })
}

export const startFakePostgres = async (behavior: FakePostgresBehavior): Promise<FakePostgres> => {
  const sockets = new Set<Socket>()
  const server = createServer((socket) => {
    sockets.add(socket)
    talkLikePostgres(socket, behavior)
  }).listen(0, LOCAL_ADDRESS)
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  return {
    address: `postgres://some-user:some-password@${LOCAL_ADDRESS}:${port}/requests`,
    close: () => {
      for (const socket of sockets) socket.destroy()
      server.close()
    },
  }
}

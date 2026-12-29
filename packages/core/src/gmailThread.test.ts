import { describe, expect, test } from 'vite-plus/test'
import { convertEachThread, convertGmailThreads, findReasonForNothing, type GmailPart } from './gmailThread.ts'
import { findWithWordRules } from './wordRules.ts'

const OWNER = 'Mia@Mail.example'
const OWNER_AS_SENDER = 'Mia Berg <MIA@mail.example>'
const FIRST_DAY = Date.parse('2026-11-02T09:00:00Z')
const ONE_DAY = 24 * 60 * 60 * 1000

const headersOf = (headers: Record<string, string>) => Object.entries(headers).map(([name, value]) => ({ name, value }))

const plain = (text: string): GmailPart => ({ mimeType: 'text/plain', filename: '', body: { data: text } })
const html = (text: string): GmailPart => ({ mimeType: 'text/html', filename: '', body: { data: text } })
const attachment: GmailPart = { ...plain('Is this a secret?'), filename: 'notes.txt' }

type MessageChange = {
  id?: string
  day?: number
  labelIds?: string[]
  headers?: Record<string, string>
  part?: GmailPart
}

const message = ({
  id = 'm1',
  day = 0,
  labelIds = ['INBOX'],
  headers = {},
  part = plain('When is the visit?'),
}: MessageChange) => ({
  id,
  labelIds,
  internalDate: String(FIRST_DAY + day * ONE_DAY),
  payload: {
    ...part,
    headers: headersOf({
      From: '"Roth, Anna" <anna@client.example>',
      To: 'mia@mail.example, Paul Lind <paul@x.example>',
      Subject: 'Visit',
      Date: 'Fri, 1 Jan 2021 00:00:00 +0000',
      ...headers,
    }),
  },
})

const convert = (...messages: unknown[]) =>
  convertGmailThreads([{ id: 't1', messages }], { ownAddress: OWNER, decodeBody: (data) => data })

const emailsOf = (...messages: unknown[]) => {
  const converted = convert(...messages)
  return converted.outcome === 'converted' ? (converted.threads[0]?.emails ?? []) : []
}

const bodyOf = (part: GmailPart): string | undefined => emailsOf(message({ part }))[0]?.body

test('turns a Gmail thread into the threads of this project', () => {
  expect(convert(message({ headers: { cc: 'Lena Vogt <lena@y.example>' } }))).toEqual({
    outcome: 'converted',
    leftOutCount: 0,
    withoutTextCount: 0,
    lastEmailAtOf: { t1: '2026-11-02T09:00:00.000Z' },
    threads: [
      {
        id: 't1',
        emails: [
          {
            id: 'm1',
            sentAt: '2026-11-02T09:00:00.000Z',
            from: { name: 'Roth, Anna', address: 'anna@client.example' },
            to: [
              { name: 'mia@mail.example', address: 'mia@mail.example', isOwn: true },
              { name: 'Paul Lind', address: 'paul@x.example' },
            ],
            cc: [{ name: 'Lena Vogt', address: 'lena@y.example' }],
            subject: 'Visit',
            body: 'When is the visit?',
          },
        ],
      },
    ],
  })
})

describe('the text of an email', () => {
  test('is the plain text when there is one', () => {
    expect(bodyOf({ mimeType: 'multipart/alternative', parts: [plain('Plain'), html('<p>HTML</p>')] })).toBe('Plain')
  })

  test.each([
    ['there is no plain text', [html('<p>When is<br>the visit?</p>')]],
    ['the plain text is empty', [plain(' \n'), html('<p>When is<br>the visit?</p>')]],
  ])('comes from the HTML when %s', (_name, parts) => {
    expect(bodyOf({ mimeType: 'multipart/alternative', parts })).toBe('When is\nthe visit?')
  })

  test('has all written parts, but no attachment and no attached email', () => {
    const text: GmailPart = { mimeType: 'multipart/alternative', parts: [plain('Hello'), html('<p>Hello</p>')] }
    const attachedEmail: GmailPart = { mimeType: 'message/rfc822', filename: '', parts: [plain('Attached?')] }
    expect(bodyOf({ mimeType: 'multipart/mixed', parts: [text, attachment, attachedEmail, plain('Bye')] })).toBe(
      'Hello\nBye',
    )
  })

  test('has no earlier emails', () => {
    expect(bodyOf(plain('Thanks.\n\nOn 2 Nov 2026 Mia wrote:\n> When?'))).toBe('Thanks.')
  })
})

test('counts emails without readable text and leaves them out', () => {
  const converted = convert(
    message({}),
    message({ id: 'm2', part: attachment }),
    message({ id: 'm3', part: plain('> Old') }),
  )
  expect(converted).toMatchObject({ withoutTextCount: 2, threads: [{ emails: [{ id: 'm1' }] }] })
})

test('leaves out a thread in which nothing is left to read', () => {
  expect(convert(message({ part: attachment }))).toEqual({
    outcome: 'converted',
    threads: [],
    leftOutCount: 0,
    withoutTextCount: 1,
    lastEmailAtOf: { t1: '2026-11-02T09:00:00.000Z' },
  })
})

test.each(['DRAFT', 'SPAM', 'TRASH', 'CHAT'])(
  'leaves out messages with the label %s without counting them',
  (label) => {
    expect(convert(message({ labelIds: [label] }))).toEqual({
      outcome: 'converted',
      threads: [],
      leftOutCount: 0,
      withoutTextCount: 0,
      lastEmailAtOf: {},
    })
  },
)

test('sorts the emails with the oldest first', () => {
  expect(emailsOf(message({ id: 'late', day: 3 }), message({ id: 'early', day: 1 })).map(({ id }) => id)).toEqual([
    'early',
    'late',
  ])
})

test('an answer from the owner of the mailbox closes the question', () => {
  const question = message({})
  const answer = message({
    id: 'm2',
    day: 1,
    labelIds: ['SENT'],
    headers: { From: OWNER_AS_SENDER },
    part: plain('On Monday.'),
  })
  const [openQuestion] = findWithWordRules({ id: 't1', emails: emailsOf(question) })
  const [answeredQuestion] = findWithWordRules({ id: 't1', emails: emailsOf(question, answer) })
  expect(openQuestion?.status).toBe('open')
  expect(answeredQuestion?.status).toBe('answered')
})

test('an email from outside that only carries the address of the owner does not close the question', () => {
  const question = message({})
  const forgedAnswer = message({ id: 'm2', day: 1, headers: { From: OWNER_AS_SENDER }, part: plain('On Monday.') })
  const emails = emailsOf(question, forgedAnswer)
  expect(emails[1]?.from).toEqual({ name: 'Mia Berg', address: 'MIA@mail.example' })
  expect(findWithWordRules({ id: 't1', emails })[0]?.status).toBe('open')
})

const nestedParts = (levels: number, innermost: GmailPart): GmailPart =>
  Array.from({ length: levels }).reduce<GmailPart>(
    (part) => ({ mimeType: 'multipart/mixed', parts: [part] }),
    innermost,
  )

describe('an email with parts inside parts', () => {
  test('is read when it is as deep as real emails are', () => {
    expect(emailsOf(message({ part: nestedParts(8, plain('Is the roof strong enough?')) }))[0]?.body).toBe(
      'Is the roof strong enough?',
    )
  })

  test('does not stop the fetch when it is far deeper than any real email', () => {
    const converted = convert(
      message({ part: nestedParts(50_000, plain('Is this read?')) }),
      message({ id: 'm2', day: 1 }),
    )
    expect(converted).toMatchObject({ outcome: 'converted', withoutTextCount: 1 })
    expect(
      emailsOf(message({ part: nestedParts(50_000, plain('Is this read?')) }), message({ id: 'm2', day: 1 })),
    ).toHaveLength(1)
  })
})

test('an email that Gmail sent for the owner is their own, also from a second address', () => {
  const [email] = emailsOf(message({ labelIds: ['SENT'], headers: { From: 'Mia <berg@second.example>' } }))
  expect(email?.from).toEqual({ name: 'Mia', address: 'berg@second.example', isOwn: true })
})

test('an email without a sender or subject is still shown', () => {
  expect(emailsOf(message({ headers: { From: '', Subject: '' } }))[0]).toMatchObject({
    from: { name: 'Unknown sender', address: '' },
    subject: 'No subject',
  })
})

test.each([[null], [{}], [{ id: 't1', messages: [{ id: 'm1', internalDate: 'yesterday' }] }]])(
  'says so when Gmail sends something unknown',
  (answer) => {
    expect(convertGmailThreads([answer], { ownAddress: OWNER, decodeBody: (data) => data })).toEqual({
      outcome: 'failed',
      reason: expect.stringContaining('Gmail'),
    })
  },
)

test('leaves out characters that a database cannot keep, and keeps the words around them', () => {
  const headers = { Subject: 'Vi\u0000sit', From: 'An\u0000na <anna@client.example>' }
  const [email] = emailsOf(message({ headers, part: plain('When is\u0000 the visit?\ud83d') }))
  expect(email).toMatchObject({ subject: 'Visit', from: { name: 'Anna' }, body: 'When is the visit?\ufffd' })
})

test('one thread in an unknown form does not stop the others, and is counted', () => {
  const known = { id: 't1', messages: [message({})] }
  const unknown = { id: 't2', messages: [message({}), { id: 'm9', internalDate: 'yesterday' }] }
  expect(convertGmailThreads([unknown, known, null], { ownAddress: OWNER, decodeBody: (data) => data })).toMatchObject({
    outcome: 'converted',
    threads: [{ id: 't1' }],
    leftOutCount: 2,
  })
})

test('converts threads one by one, so each one that could not be read keeps its name', () => {
  const settings = { ownAddress: OWNER, decodeBody: (data: string) => data }
  const thread = (id: string, ...messages: unknown[]) => ({
    id,
    answer: { id, messages },
    isGone: false,
  })
  const read = [
    thread('visit', message({}), message({ id: 'm2', day: 3, part: plain('') })),
    thread('fence', message({ id: 'm3' })),
    thread('no-text', message({ part: plain(' ') }), message({ id: 'm4', day: 9, labelIds: ['TRASH'] })),
    { id: 'gone', answer: null, isGone: true },
    { id: 'odd', answer: 'thread', isGone: false },
  ]
  expect(convertEachThread(read, settings)).toEqual({
    threads: [
      { id: 'visit', emails: [expect.objectContaining({ id: 'm1' })] },
      { id: 'fence', emails: [expect.objectContaining({ id: 'm3' })] },
    ],
    readIds: ['visit', 'fence', 'no-text', 'gone', 'odd'],
    goneIds: ['gone'],
    leftOutIds: ['gone', 'odd'],
    withoutTextOf: { visit: 1, 'no-text': 1 },
    lastEmailAtOf: {
      visit: '2026-11-05T09:00:00.000Z',
      fence: '2026-11-02T09:00:00.000Z',
      'no-text': '2026-11-02T09:00:00.000Z',
    },
  })
})

test('says why nothing could be read, and only then', () => {
  const settings = { ownAddress: OWNER, decodeBody: (data: string) => data }
  const good = { id: 'visit', answer: { id: 'visit', messages: [message({})] }, isGone: false }
  const gone = { id: 'gone', answer: null, isGone: true }
  const odd = { id: 'odd', answer: 'thread', isGone: false }
  const findReason = (...asked: (typeof odd | typeof good | typeof gone)[]) =>
    findReasonForNothing(asked, convertEachThread(asked, settings))
  expect(findReason()).toBeNull()
  expect(findReason(good, gone, odd)).toBeNull()
  expect(findReason(gone)).toMatchObject({ reason: expect.stringContaining('gone') })
  expect(findReason(odd)).toMatchObject({ reason: expect.stringContaining('does not know') })
  expect(findReason(gone, odd)).toMatchObject({ reason: expect.stringContaining('does not know') })
})

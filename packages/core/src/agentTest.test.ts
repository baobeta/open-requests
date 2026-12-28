import { expect, test } from 'vite-plus/test'
import { joinAgentTests, readAgentTest } from './agentTest.ts'

const anna = { name: 'Anna', address: 'anna@client.example' }
const ola = { name: 'Ola', address: 'ola@firm.example' }

const material = {
  projects: [{ name: 'Lake Solar', words: ['Lakeside'] }],
  roles: [{ address: anna.address, role: 'client' }],
  files: [{ id: 'note', project: 'Lake Solar', title: 'Note', updatedAt: '2026-11-01', text: 'The cable is 90 m.' }],
  contacts: [{ project: 'Lake Solar', name: 'Eva', address: 'eva@plans.example', provides: 'Plans' }],
  threads: [
    {
      id: 'x01',
      project: 'Lake Solar',
      emails: [
        {
          id: 'x01-1',
          sentAt: '2026-11-10T09:00:00Z',
          from: anna,
          to: [ola],
          cc: [],
          subject: 'Lakeside',
          body: 'How long is the cable?',
        },
      ],
    },
  ],
  requests: [{ threadId: 'x01', emailId: 'x01-1', quote: 'How long is the cable?' }],
}
const answer = {
  threadId: 'x01',
  quote: 'How long is the cable?',
  nextStep: 'reply',
  addressToAsk: null,
  mustMention: [['90 m', '90 metres']],
  mustNotMention: [],
  why: 'The note has it',
}
const today = new Date('2026-11-20T09:00:00Z')

const read = (changedAnswer: object = {}) =>
  readAgentTest(JSON.stringify(material), JSON.stringify({ answers: [{ ...answer, ...changedAnswer }] }), today)

test('turns the two files into open requests with their expected next steps', () => {
  const { items, threads, files, contacts, roles, cases } = read()
  const requestId = 'x01-1 how long is the cable?'
  expect(items).toMatchObject([{ id: requestId, project: 'Lake Solar', daysWaiting: 10, needsPersonToCheck: false }])
  expect([threads.length, files.length, contacts.length, roles.length]).toEqual([1, 1, 1, 1])
  expect(cases).toEqual([
    {
      requestId,
      expectedNextStep: 'reply',
      addressToAsk: null,
      answerTo: null,
      mustMention: [['90 m', '90 metres']],
      mustNotMention: [],
      falseAnswers: [],
    },
  ])
})

test('knows the colleagues of the invented firm', () => {
  expect(read().threads[0]?.emails[0]).toMatchObject({ from: anna, to: [{ ...ola, isColleague: true }] })
})

test('reads who should get the answer when it is somebody else', () => {
  expect(read({ answerTo: 'eva@plans.example' }).cases).toMatchObject([{ answerTo: 'eva@plans.example' }])
})

test('does not accept an answer without its request', () => {
  expect(() => read({ threadId: 'x02' })).toThrow('x02 has an answer but no request')
})

test('joins several tests into one', () => {
  const joined = joinAgentTests([read(), read()])
  expect([joined.items.length, joined.cases.length, joined.files.length]).toEqual([2, 2, 2])
})

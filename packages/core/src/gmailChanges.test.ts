import { describe, expect, test } from 'vite-plus/test'
import {
  addCounts,
  chooseThreadsToRead,
  findLabelId,
  joinChanges,
  mergeWithLastFetch,
  mustAskForList,
  readHistoryPage,
} from './gmailChanges.ts'

const LABEL = 'Label_7'
const UNKNOWN = { outcome: 'failed', reason: expect.stringContaining('does not know') }

const messageOf = (threadId: string, labelIds?: string[]) => ({ id: `${threadId}-1`, threadId, labelIds })
const pageWith = (record: Record<string, unknown>) => ({ history: [{ id: '1001', ...record }], historyId: '1005' })
const readOne = (record: Record<string, unknown>, labelId: string | null = LABEL) =>
  readHistoryPage(pageWith(record), labelId)

describe('a page of changes at Gmail', () => {
  test('without any change has only the place where the next check goes on', () => {
    expect(readHistoryPage({ historyId: '1005' }, LABEL)).toEqual({
      outcome: 'read',
      changedIds: [],
      possiblyNewIds: [],
      historyId: '1005',
      nextPageToken: null,
    })
  })

  test('names every thread once, over all its records, and the next page', () => {
    const page = {
      history: [
        { id: '1001', messagesAdded: [{ message: messageOf('a') }, { message: messageOf('b') }] },
        { id: '1002', messagesDeleted: [{ message: messageOf('a') }, { message: messageOf('e') }] },
        { id: '1003', labelsAdded: [{ labelIds: [LABEL], message: messageOf('c') }] },
        { id: '1004', labelsRemoved: [{ labelIds: [LABEL], message: messageOf('d') }] },
      ],
      historyId: '1005',
      nextPageToken: 'second',
    }
    expect(readHistoryPage(page, LABEL)).toMatchObject({
      changedIds: ['a', 'b', 'e', 'c', 'd'],
      nextPageToken: 'second',
    })
  })

  test('an email that has the label can belong to a thread that is new on the list', () => {
    expect(readOne({ messagesAdded: [{ message: messageOf('a', ['INBOX', LABEL]) }] })).toMatchObject({
      changedIds: ['a'],
      possiblyNewIds: ['a'],
    })
  })

  test('an email without the label is a change, because it can be a reply in a thread that has the label', () => {
    expect(readOne({ messagesAdded: [{ message: messageOf('a', ['INBOX']) }] })).toMatchObject({
      changedIds: ['a'],
      possiblyNewIds: [],
    })
  })

  test('a thread can be new when Gmail does not say which labels the email has', () => {
    expect(readOne({ messagesAdded: [{ message: messageOf('a') }] })).toMatchObject({ possiblyNewIds: ['a'] })
  })

  test.each(['labelsAdded', 'labelsRemoved'])('counts %s when it is the label, or decides what is read', (kind) => {
    for (const label of [LABEL, 'TRASH', 'SPAM', 'DRAFT', 'CHAT'])
      expect(readOne({ [kind]: [{ labelIds: ['INBOX', label], message: messageOf('a') }] })).toMatchObject({
        changedIds: ['a'],
        possiblyNewIds: ['a'],
      })
  })

  test.each(['labelsAdded', 'labelsRemoved'])(
    'does not count %s for another label, so reading an email in Gmail costs nothing',
    (kind) => {
      const message = messageOf('a', [LABEL, 'INBOX'])
      expect(readOne({ [kind]: [{ labelIds: ['UNREAD', 'STARRED'], message }] })).toMatchObject({
        changedIds: [],
        possiblyNewIds: [],
      })
    },
  )

  test('counts every change of labels when Gmail does not name them, or the label is not known', () => {
    const both = { changedIds: ['a'], possiblyNewIds: ['a'] }
    expect(readOne({ labelsAdded: [{ message: messageOf('a') }] })).toMatchObject(both)
    expect(readOne({ labelsAdded: [{ labelIds: ['UNREAD'], message: messageOf('a') }] }, null)).toMatchObject(both)
    expect(readOne({ messagesAdded: [{ message: messageOf('a', ['INBOX']) }] }, null)).toMatchObject(both)
  })

  test.each([
    ['no page', 'history'],
    ['a page that does not say where the next check goes on', { history: [] }],
    ['a list in another form', { history: 'none', historyId: '1005' }],
    ['a change without a thread', pageWith({ messagesAdded: [{ message: { id: 'a-1' } }] })],
    ['a change without an email', pageWith({ messagesDeleted: [{}] })],
  ])('in an unknown form is a failure: %s', (_name, answer) => {
    expect(readHistoryPage(answer, LABEL)).toEqual(UNKNOWN)
  })

  test('is joined with the other pages, and the next check goes on where the first page was made', () => {
    const first = { changedIds: ['a', 'b'], possiblyNewIds: ['a'], historyId: '1005' }
    const second = { changedIds: ['b', 'c'], possiblyNewIds: ['c'], historyId: '1009' }
    expect(joinChanges([first, second])).toEqual({
      changedIds: ['a', 'b', 'c'],
      possiblyNewIds: ['a', 'c'],
      historyId: '1005',
    })
  })
})

describe('the id of the label', () => {
  const labels = [
    { id: 'INBOX', name: 'INBOX' },
    { id: 'Label_6', name: 'clients' },
    { id: LABEL, name: 'Clients' },
  ]

  test('is found by its name, first in the same writing and then in any', () => {
    expect(findLabelId({ labels }, 'Clients')).toEqual({ outcome: 'found', labelId: LABEL })
    expect(findLabelId({ labels }, 'CLIENTS')).toEqual({ outcome: 'found', labelId: 'Label_6' })
  })

  test('is missing when the person has no such label', () => {
    expect(findLabelId({ labels }, 'Projects')).toEqual({ outcome: 'found', labelId: null })
    expect(findLabelId({}, 'Projects')).toEqual({ outcome: 'found', labelId: null })
  })

  test('is a failure when Gmail sends an unknown form', () => {
    expect(findLabelId({ labels: 'none' }, 'Clients')).toEqual(UNKNOWN)
    expect(findLabelId({ labels: [{ id: LABEL }] }, 'Clients')).toEqual(UNKNOWN)
  })
})

describe('what a check has to read', () => {
  const known = { threadIds: ['a', 'b'], leftOutIds: [], withoutTextOf: { b: 2, c: 1 }, labelId: LABEL }
  const nothing = { changedIds: [], possiblyNewIds: [], labelId: LABEL }

  test('is nothing more when no thread of the list changed', () => {
    expect(mustAskForList(nothing, known)).toBe(false)
    expect(mustAskForList({ ...nothing, changedIds: ['private'] }, known)).toBe(false)
  })

  test.each([
    ['a thread on the list changed', { changedIds: ['b'] }, {}],
    ['a thread without any text changed', { changedIds: ['c'] }, {}],
    ['a thread can be new', { possiblyNewIds: ['new'] }, {}],
    ['a thread could not be read before', {}, { leftOutIds: ['odd'] }],
    ['the label was made again under the same name', { labelId: 'Label_8' }, {}],
  ])('is the list of Gmail when %s', (_name, changes, change) => {
    expect(mustAskForList({ ...nothing, ...changes }, { ...known, ...change })).toBe(true)
  })

  test('are only the listed threads that changed, are new or could not be read before', () => {
    const listed = ['new', 'b', 'a', 'c', 'odd']
    const withOdd = { ...known, leftOutIds: ['odd'] }
    expect(chooseThreadsToRead(listed, ['b', 'private'], withOdd)).toEqual(['new', 'b', 'odd'])
    expect(chooseThreadsToRead(listed, ['c'], withOdd)).toEqual(['new', 'c', 'odd'])
  })
})

describe('the list after a check', () => {
  const known = { threadIds: ['a', 'b', 'gone'], leftOutIds: ['odd'], withoutTextOf: { b: 2, c: 1, gone: 1 } }

  test('has the order of Gmail, the new content, and no thread that Gmail does not list any more', () => {
    const read = { threadIds: ['new', 'b'], leftOutIds: [], withoutTextOf: { new: 1 }, readIds: ['new', 'b', 'odd'] }
    expect(mergeWithLastFetch({ listedIds: ['new', 'b', 'a', 'c'], hasMore: true }, known, read)).toEqual({
      threadIds: ['new', 'b', 'a'],
      hasMore: true,
      leftOutIds: [],
      withoutTextOf: { new: 1, c: 1 },
      leftOutCount: 0,
      withoutTextCount: 2,
    })
  })

  test('is the one from before when nothing changed, with the emails without text', () => {
    const before = { threadIds: ['a'], leftOutIds: [], withoutTextOf: { a: 2, c: 1 }, hasMore: true }
    expect(addCounts(before)).toEqual({ ...before, leftOutCount: 0, withoutTextCount: 3 })
  })

  test('does not show a thread that changed and could not be read, but counts it', () => {
    const read = { threadIds: [], leftOutIds: ['b', 'odd'], withoutTextOf: {}, readIds: ['b', 'odd'] }
    expect(mergeWithLastFetch({ listedIds: ['b', 'a', 'odd'], hasMore: false }, known, read)).toEqual({
      threadIds: ['a'],
      hasMore: false,
      leftOutIds: ['b', 'odd'],
      withoutTextOf: {},
      leftOutCount: 2,
      withoutTextCount: 0,
    })
  })
})

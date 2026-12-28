import { describe, expect, test } from 'vite-plus/test'
import { chooseThreadsToRead, joinChanges, mergeWithLastFetch, readHistoryPage } from './gmailChanges.ts'

const LABEL = 'Label_7'
const UNKNOWN = { outcome: 'failed', reason: expect.stringContaining('does not know') }

const messageOf = (threadId: string, labelIds?: string[]) => ({ id: `${threadId}-1`, threadId, labelIds })
const pageWith = (record: Record<string, unknown>) => ({ history: [{ id: '1001', ...record }], historyId: '1005' })
const readOne = (record: Record<string, unknown>) => readHistoryPage(pageWith(record))

describe('a page of changes at Gmail', () => {
  test('without any change has only the place where the next check goes on', () => {
    expect(readHistoryPage({ historyId: '1005' })).toEqual({
      outcome: 'read',
      changedIds: [],
      historyId: '1005',
      nextPageToken: null,
    })
  })

  test('names every thread once, over all its records, and the next page', () => {
    const page = {
      history: [
        { id: '1001', messagesAdded: [{ message: messageOf('a') }, { message: messageOf('b') }] },
        { id: '1002', messagesDeleted: [{ message: messageOf('a') }, { message: messageOf('e') }] },
        { id: '1003', labelsAdded: [{ labelIds: ['TRASH'], message: messageOf('c') }] },
        { id: '1004', labelsRemoved: [{ labelIds: ['TRASH'], message: messageOf('d') }] },
      ],
      historyId: '1005',
      nextPageToken: 'second',
    }
    expect(readHistoryPage(page)).toMatchObject({
      changedIds: ['a', 'b', 'e', 'c', 'd'],
      nextPageToken: 'second',
    })
  })

  test.each(['labelsAdded', 'labelsRemoved'])('counts %s when the label decides whether an email is read', (kind) => {
    for (const label of ['TRASH', 'SPAM', 'DRAFT', 'CHAT'])
      expect(readOne({ [kind]: [{ labelIds: ['INBOX', label], message: messageOf('a') }] })).toMatchObject({
        changedIds: ['a'],
      })
  })

  test.each(['labelsAdded', 'labelsRemoved'])(
    'does not count %s for another label, so reading an email in Gmail costs nothing',
    (kind) => {
      const message = messageOf('a', [LABEL, 'INBOX'])
      expect(readOne({ [kind]: [{ labelIds: ['UNREAD', 'STARRED', LABEL], message }] })).toMatchObject({
        changedIds: [],
      })
    },
  )

  test('counts a change of labels when Gmail does not name them', () => {
    expect(readOne({ labelsAdded: [{ message: messageOf('a') }] })).toMatchObject({ changedIds: ['a'] })
  })

  test.each([
    ['no page', 'history'],
    ['a page that does not say where the next check goes on', { history: [] }],
    ['a list in another form', { history: 'none', historyId: '1005' }],
    ['a change without a thread', pageWith({ messagesAdded: [{ message: { id: 'a-1' } }] })],
    ['a change without an email', pageWith({ messagesDeleted: [{}] })],
  ])('in an unknown form is a failure: %s', (_name, answer) => {
    expect(readHistoryPage(answer)).toEqual(UNKNOWN)
  })

  test('is joined with the other pages, and the next check goes on where the first page was made', () => {
    const first = { changedIds: ['a', 'b'], historyId: '1005' }
    const second = { changedIds: ['b', 'c'], historyId: '1009' }
    expect(joinChanges([first, second])).toEqual({
      changedIds: ['a', 'b', 'c'],
      historyId: '1005',
    })
  })
})

describe('what a check has to read', () => {
  const known = { threadIds: ['a', 'b'], leftOutIds: [], withoutTextOf: { b: 2, c: 1 } }

  test('are only the listed threads that changed, are new or could not be read before', () => {
    const listed = ['new', 'b', 'a', 'c', 'odd']
    const withOdd = { ...known, leftOutIds: ['odd'] }
    expect(chooseThreadsToRead(listed, ['b', 'private'], withOdd)).toEqual(['new', 'b', 'odd'])
    expect(chooseThreadsToRead(listed, ['c'], withOdd)).toEqual(['new', 'c', 'odd'])
    expect(chooseThreadsToRead(listed, [], { ...known, leftOutIds: ['b'] })).toEqual(['new', 'b', 'odd'])
  })
})

describe('the list after a check', () => {
  const known = { threadIds: ['a', 'b', 'gone'], leftOutIds: ['odd'], withoutTextOf: { b: 2, c: 1, gone: 1 } }

  test('has the order of Gmail, the new content, and no thread that Gmail does not list any more', () => {
    const read = {
      threadIds: ['new', 'b'],
      leftOutIds: [],
      withoutTextOf: { new: 1 },
      readIds: ['new', 'b', 'odd'],
      goneIds: [],
    }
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
    const before = { threadIds: ['a'], leftOutIds: [], withoutTextOf: { a: 2, c: 1 } }
    const nothing = { threadIds: [], leftOutIds: [], withoutTextOf: {}, readIds: [], goneIds: [] }
    expect(mergeWithLastFetch({ listedIds: ['a', 'c'], hasMore: true }, before, nothing)).toEqual({
      ...before,
      hasMore: true,
      leftOutCount: 0,
      withoutTextCount: 3,
    })
  })

  test('still has a thread that Gmail now sends in an unknown form, with its saved emails, and counts it', () => {
    const read = { threadIds: [], leftOutIds: ['b', 'odd'], withoutTextOf: {}, readIds: ['b', 'odd'], goneIds: [] }
    expect(mergeWithLastFetch({ listedIds: ['b', 'a', 'odd'], hasMore: false }, known, read)).toEqual({
      threadIds: ['b', 'a'],
      hasMore: false,
      leftOutIds: ['b', 'odd'],
      withoutTextOf: {},
      leftOutCount: 2,
      withoutTextCount: 0,
    })
  })

  test('does not have a thread any more that was deleted before it could be read', () => {
    const read = { threadIds: [], leftOutIds: ['b'], withoutTextOf: {}, readIds: ['b'], goneIds: ['b'] }
    const merged = mergeWithLastFetch({ listedIds: ['b', 'a'], hasMore: false }, known, read)
    expect(merged).toMatchObject({ threadIds: ['a'], leftOutIds: ['b'] })
  })
})

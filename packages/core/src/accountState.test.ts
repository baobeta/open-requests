import { describe, expect, test } from 'vite-plus/test'
import {
  adoptAccount,
  adoptDeletion,
  adoptFetchStart,
  adoptSignOut,
  chooseListToLoad,
  endSession,
  mustAskAgain,
  NOTHING_IN_ADDRESS,
  startAccount,
  type AccountState,
} from './accountState.ts'

const signedIn = (change: object = {}) => ({
  outcome: 'signed-in',
  personId: 'id-of-mia',
  address: 'mia@firm.example',
  mailbox: {
    fetchedAt: '2026-11-20T09:00:00.000Z',
    hasMore: false,
    isFetching: false,
    needsSignIn: false,
    problem: null,
    ...change,
  },
})
const answered = (answer: object, before = startAccount(NOTHING_IN_ADDRESS)): AccountState =>
  adoptAccount(before, JSON.stringify(answer))

describe('the list', () => {
  test('is loaded at once when no sign-in is needed', () => {
    expect(chooseListToLoad(startAccount(NOTHING_IN_ADDRESS))).toBeNull()
    expect(chooseListToLoad(answered({ outcome: 'no-sign-in-needed' }))).not.toBeNull()
  })

  test('is loaded for a person only after the first fetch, and again after every fetch', () => {
    expect(chooseListToLoad(answered(signedIn({ fetchedAt: null, isFetching: true })))).toBeNull()
    const first = chooseListToLoad(answered(signedIn()))
    expect(first).not.toBeNull()
    expect(chooseListToLoad(answered(signedIn({ isFetching: true })))).toBe(first)
    expect(chooseListToLoad(answered(signedIn({ fetchedAt: '2026-11-20T09:06:00.000Z' })))).not.toBe(first)
  })

  test('is loaded again when another person signed in with this browser', () => {
    const other = answered({ ...signedIn(), personId: 'id-of-tom' })
    expect(chooseListToLoad(other)).not.toBe(chooseListToLoad(answered(signedIn())))
  })

  test('is gone when the session ended', () => {
    expect(chooseListToLoad(endSession(answered(signedIn())))).toBeNull()
    expect(chooseListToLoad(answered({ outcome: 'sign-in-needed' }))).toBeNull()
  })
})

describe('somebody else who signed in in the same browser', () => {
  const tom = { ...signedIn(), personId: 'id-of-tom', address: 'tom@firm.example' }

  test('is named, so nobody mistakes the new list for the own one', () => {
    const { answer, message } = answered(tom, answered(signedIn()))
    expect(answer).toMatchObject({ personId: 'id-of-tom' })
    expect(message).toMatchObject({ title: expect.stringContaining('Somebody else signed in') })
    expect(message?.text).toContain('tom@firm.example')
    expect(message?.text).not.toContain('Nothing was changed by your last click')
  })

  test('is told together with the last click that changed nothing', () => {
    const { message } = adoptAccount(answered(signedIn()), JSON.stringify(tom), true)
    expect(message?.text).toContain('Nothing was changed by your last click')
  })

  test('is no news for the same person, or on the sign-in screen', () => {
    expect(answered(signedIn({ hasMore: true }), answered(signedIn())).message).toBeNull()
    expect(answered(tom, answered({ outcome: 'sign-in-needed' })).message).toBeNull()
  })
})

describe('asking the server again', () => {
  test('happens only while emails are fetched', () => {
    expect(mustAskAgain(answered(signedIn({ isFetching: true })))).toBe(true)
    expect(mustAskAgain(answered(signedIn()))).toBe(false)
    expect(mustAskAgain(endSession(answered(signedIn({ isFetching: true }))))).toBe(false)
    expect(mustAskAgain(startAccount(NOTHING_IN_ADDRESS))).toBe(false)
  })

  test('goes on when one answer is lost, and what is known stays on the page', () => {
    const fetching = answered(signedIn({ isFetching: true }))
    expect(adoptAccount(fetching, null)).toEqual(fetching)
    expect(mustAskAgain(adoptAccount(fetching, 'Not found'))).toBe(true)
  })
})

test('a page that never got an answer knows that it failed, and not only that it waits', () => {
  expect(startAccount(NOTHING_IN_ADDRESS).isAnswered).toBe(false)
  expect(adoptAccount(startAccount(NOTHING_IN_ADDRESS), null)).toMatchObject({ isAnswered: true, answer: null })
})

test('a started fetch shows at once, and one that was not started says why', () => {
  const started = adoptFetchStart(answered(signedIn()), JSON.stringify({ outcome: 'started' }))
  expect(mustAskAgain(started)).toBe(true)
  const refused = adoptFetchStart(started, JSON.stringify({ outcome: 'not-started', reason: 'Too early' }))
  expect(refused.message).toMatchObject({ text: 'Too early' })
  expect(adoptFetchStart(refused, JSON.stringify({ outcome: 'started' })).message).toBeNull()
  expect(adoptFetchStart(answered(signedIn()), null).message).toMatchObject({ text: expect.stringContaining('again') })
})

test('signing out and deleting end on the sign-in screen, but not when the server did not do it', () => {
  const before = answered(signedIn())
  const signInNeeded = JSON.stringify({ outcome: 'sign-in-needed' })
  expect(adoptSignOut(before, signInNeeded)).toMatchObject({ answer: { outcome: 'sign-in-needed' }, message: null })
  expect(adoptSignOut(before, null)).toMatchObject({ answer: before.answer, message: { text: expect.any(String) } })

  const deleted = adoptDeletion(before, JSON.stringify({ outcome: 'deleted', notice: null }))
  expect(deleted).toMatchObject({ answer: { outcome: 'sign-in-needed' }, message: { title: expect.any(String) } })
  expect(deleted.message?.text).toMatch(/deleted from the database.* Google has ended\. Traces can stay.* backups/)
  const withNotice = adoptDeletion(before, JSON.stringify({ outcome: 'deleted', notice: 'Remove the permission' }))
  expect(withNotice.message?.text).toMatch(/^Remove the permission\. Traces can stay/)
  expect(adoptDeletion(before, null)).toMatchObject({ answer: before.answer, message: { text: expect.any(String) } })
})

test('a session that ended is told, but a page without a sign-in never shows one', () => {
  expect(endSession(answered(signedIn())).message).not.toBeNull()
  const invented = answered({ outcome: 'no-sign-in-needed' })
  expect(endSession(invented)).toEqual(invented)
})

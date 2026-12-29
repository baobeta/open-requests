import { describe, expect, test } from 'vite-plus/test'
import {
  adoptAccount,
  adoptDeletion,
  adoptFetchStart,
  adoptSignOut,
  chooseListToLoad,
  endSession,
  isDeletionUnclear,
  isFetchUnclear,
  mayAskNow,
  mustAskAgain,
  mustLookNowAndThen,
  NOTHING_IN_ADDRESS,
  startAccount,
  startDeletion,
  type AccountState,
} from './accountState.ts'

const signedIn = (change: object = {}) => ({
  outcome: 'signed-in',
  personId: 'id-of-mia',
  address: 'mia@firm.example',
  emailUse: { label: 'Clients', checkEveryMinutes: 15, keepEmailsDays: 90, isSentToClaude: false },
  mailbox: {
    fetchedAt: '2026-11-20T09:00:00.000Z',
    hasMore: false,
    leftOutCount: 0,
    isFetching: false,
    needsSignIn: false,
    problem: null,
    nextFetchAt: null,
    isPlanned: true,
    ...change,
  },
})
const SIGN_IN_NEEDED = {
  outcome: 'sign-in-needed',
  emailUse: { label: 'Clients', checkEveryMinutes: 15, keepEmailsDays: 90, isSentToClaude: false },
}
const STARTED = JSON.stringify({ outcome: 'started' })
const NOT_STARTED = JSON.stringify({ outcome: 'not-started', reason: 'Too early' })
const DELETED = JSON.stringify({ outcome: 'deleted', notice: null })
const REFUSED_BY_SERVER = { status: 500, text: null }
const answerWith = (text: string) => ({ status: 200, text })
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
    expect(chooseListToLoad(answered(SIGN_IN_NEEDED))).toBeNull()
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
    expect(answered(tom, answered(SIGN_IN_NEEDED)).message).toBeNull()
  })
})

describe('looking for new emails that a check in the background found', () => {
  test('happens now and then for a person who is signed in and does nothing else', () => {
    expect(mustLookNowAndThen(answered(signedIn()))).toBe(true)
    expect(mustLookNowAndThen(answered(signedIn({ fetchedAt: null })))).toBe(true)
  })

  test('does not happen on the sign-in screen, for invented emails, or while something else is asked', () => {
    expect(mustLookNowAndThen(startAccount(NOTHING_IN_ADDRESS))).toBe(false)
    expect(mustLookNowAndThen(answered(SIGN_IN_NEEDED))).toBe(false)
    expect(mustLookNowAndThen(answered({ outcome: 'no-sign-in-needed' }))).toBe(false)
    expect(mustLookNowAndThen(answered(signedIn({ isFetching: true })))).toBe(false)
    expect(mustLookNowAndThen(startDeletion(answered(signedIn())))).toBe(false)
  })
})

describe('asking the server again', () => {
  test('happens only while emails are fetched', () => {
    expect(mustAskAgain(answered(signedIn({ isFetching: true })))).toBe(true)
    expect(mustAskAgain(answered(signedIn()))).toBe(false)
    expect(mustAskAgain(endSession(answered(signedIn({ isFetching: true }))))).toBe(false)
    expect(mustAskAgain(startAccount(NOTHING_IN_ADDRESS))).toBe(false)
  })

  test('needs a person who uses the page, but not while the first emails are fetched', () => {
    const [used, unused, hidden] = [
      { isVisible: true, isUsed: true },
      { isVisible: true, isUsed: false },
      { isVisible: false, isUsed: false },
    ]
    const nextFetch = answered(signedIn({ isFetching: true }))
    expect(mayAskNow(nextFetch, used)).toBe(true)
    expect(mayAskNow(nextFetch, unused)).toBe(false)
    const firstFetch = answered(signedIn({ isFetching: true, fetchedAt: null }))
    expect(mayAskNow(firstFetch, unused)).toBe(true)
    expect(mayAskNow(firstFetch, hidden)).toBe(false)
    expect(mayAskNow(answered(signedIn({ fetchedAt: null })), unused)).toBe(false)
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
  const refused = adoptFetchStart(answered(signedIn()), NOT_STARTED)
  expect(refused.message).toMatchObject({ text: 'Too early', isInformation: true })
  expect(adoptFetchStart(answered(signedIn()), null).message?.isInformation).toBeUndefined()
  expect(adoptFetchStart(refused, JSON.stringify({ outcome: 'started' })).message).toBeNull()
  expect(adoptFetchStart(answered(signedIn()), null).message).toMatchObject({ text: expect.stringContaining('again') })
})

describe('the note that no new check was started', () => {
  const refused = adoptFetchStart(answered(signedIn()), NOT_STARTED)

  test('does not come from a second click while the first one already fetches', () => {
    const fetching = adoptFetchStart(answered(signedIn({ fetchedAt: null })), STARTED)
    expect(adoptFetchStart(fetching, NOT_STARTED)).toEqual(fetching)
    expect(adoptFetchStart(fetching, null)).toEqual(fetching)
  })

  test('goes when it turns out that a fetch runs, or that newer emails are there', () => {
    expect(answered(signedIn(), refused).message).toEqual(refused.message)
    expect(answered(signedIn({ isFetching: true }), refused).message).toBeNull()
    expect(answered(signedIn({ fetchedAt: '2026-11-20T09:06:00.000Z' }), refused).message).toBeNull()
  })

  test('takes no other message with it', () => {
    const failed = adoptSignOut(answered(signedIn()), null)
    expect(answered(signedIn({ isFetching: true }), failed).message).toEqual(failed.message)
  })

  test('is checked with the server, unless the fetch certainly started', () => {
    expect(isFetchUnclear(refused)).toBe(true)
    expect(isFetchUnclear(adoptFetchStart(answered(signedIn()), null))).toBe(true)
    expect(isFetchUnclear(adoptFetchStart(answered(signedIn()), STARTED))).toBe(false)
    expect(isFetchUnclear(adoptFetchStart(endSession(answered(signedIn())), null))).toBe(false)
  })
})

describe('deleting', () => {
  const deleting = startDeletion(answered(signedIn()))
  const deleted = DELETED

  test('is known until the server answered, also when the page asks for the state meanwhile', () => {
    expect(answered(signedIn()).isDeleting).toBe(false)
    expect(deleting.isDeleting).toBe(true)
    expect(answered(signedIn(), deleting).isDeleting).toBe(true)
    expect(adoptDeletion(deleting, answerWith(deleted)).isDeleting).toBe(false)
    expect(adoptDeletion(deleting, REFUSED_BY_SERVER)).toMatchObject({ isDeleting: false, answer: deleting.answer })
  })

  test('is not disturbed by a state or an ended session that it causes itself', () => {
    expect(answered(SIGN_IN_NEEDED, deleting)).toBe(deleting)
    expect(answered(signedIn({ fetchedAt: null }), deleting)).toBe(deleting)
    expect(endSession(deleting)).toBe(deleting)
    expect(mustAskAgain(startDeletion(answered(signedIn({ isFetching: true }))))).toBe(false)
  })

  test('says what it did when it worked, as information and not as a warning', () => {
    const { answer, message } = adoptDeletion(deleting, answerWith(DELETED))
    expect(answer).toEqual(SIGN_IN_NEEDED)
    expect(message).toMatchObject({ title: 'Your emails are deleted', isInformation: true })
  })

  test('with a session that had ended before says that this click deleted nothing, and claims no more', () => {
    const { answer, message, isDeleting } = adoptDeletion(deleting, { status: 401, text: 'Sign in first' })
    expect({ answer, isDeleting }).toEqual({ answer: SIGN_IN_NEEDED, isDeleting: false })
    expect(message).toMatchObject({ title: 'You are signed out', text: expect.stringContaining('This click deleted') })
  })

  describe('whose answer was lost', () => {
    const unclear = adoptDeletion(deleting, { status: null, text: null })

    test('is called unclear until the page knows more', () => {
      expect(isDeletionUnclear(unclear)).toBe(true)
      expect(unclear.message?.title).toBe('It is not known whether your emails were deleted')
      expect(adoptAccount(unclear, null).message).toEqual(unclear.message)
      expect(isDeletionUnclear(adoptDeletion(deleting, { status: 200, text: '<html>' }))).toBe(true)
    })

    test('was done when the person is signed out now', () => {
      const { answer, message } = answered(SIGN_IN_NEEDED, unclear)
      expect(answer).toEqual(SIGN_IN_NEEDED)
      expect(message?.title).toBe('Your emails are deleted')
      expect(message?.text).toContain('myaccount.google.com/permissions')
      expect(endSession(unclear).message).toEqual(message)
    })

    test('was not done when the person is still signed in', () => {
      const known = answered(signedIn(), unclear)
      expect(known.message?.title).toBe('Your emails were not deleted')
      expect(isDeletionUnclear(known)).toBe(false)
    })
  })

  test('ends when somebody else signed in', () => {
    const tom = JSON.stringify({ ...signedIn(), personId: 'id-of-tom' })
    expect(adoptAccount(deleting, tom, true).isDeleting).toBe(false)
    expect(adoptAccount(deleting, null, true).isDeleting).toBe(false)
  })

  test('takes an older message away and starts only for a person who is signed in', () => {
    expect(startDeletion(adoptSignOut(answered(signedIn()), null)).message).toBeNull()
    const signedOut = answered(SIGN_IN_NEEDED)
    expect(startDeletion(signedOut)).toEqual(signedOut)
  })
})

test('a problem of the last fetch is gone as soon as a new one starts', () => {
  const failed = answered(signedIn({ problem: 'Google could not be reached' }))
  expect(adoptFetchStart(failed, STARTED).answer).toMatchObject({ mailbox: { isFetching: true, problem: null } })
})

test('signing out and deleting end on the sign-in screen, but not when the server did not do it', () => {
  const before = answered(signedIn())
  expect(adoptSignOut(before, JSON.stringify(SIGN_IN_NEEDED))).toMatchObject({ answer: SIGN_IN_NEEDED, message: null })
  expect(adoptSignOut(before, null)).toMatchObject({ answer: before.answer, message: { text: expect.any(String) } })

  const deleted = adoptDeletion(before, answerWith(DELETED))
  expect(deleted).toMatchObject({ answer: SIGN_IN_NEEDED, message: { title: expect.any(String) } })
  expect(deleted.message?.text).toMatch(/deleted from the database.* Google has ended\. Traces can stay.* backups/)
  const withNotice = adoptDeletion(
    before,
    answerWith(JSON.stringify({ outcome: 'deleted', notice: 'Remove the permission' })),
  )
  expect(withNotice.message?.text).toMatch(/^Remove the permission\. Traces can stay/)
  expect(withNotice.message?.isInformation).toBeUndefined()
  expect(adoptDeletion(before, REFUSED_BY_SERVER)).toMatchObject({
    answer: before.answer,
    message: { text: expect.any(String) },
  })
})

describe('an answer that comes after the session ended', () => {
  const ended = endSession(answered(signedIn()))
  const noSession = 'Sign in first'

  test('does not claim that the person is still signed in, or that a fetch failed', () => {
    expect(adoptSignOut(ended, noSession)).toEqual(ended)
    expect(adoptFetchStart(ended, noSession)).toEqual(ended)
    expect(adoptFetchStart(ended, JSON.stringify({ outcome: 'started' }))).toEqual(ended)
  })
})

test('a session that ended while the page asked for the state is told too, but no sign-out of the person', () => {
  expect(answered(SIGN_IN_NEEDED, answered(signedIn())).message).toMatchObject({ title: 'You are signed out' })
  expect(answered(SIGN_IN_NEEDED).message).toBeNull()
  const signedOut = adoptSignOut(answered(signedIn()), JSON.stringify(SIGN_IN_NEEDED))
  expect(answered(SIGN_IN_NEEDED, signedOut).message).toBeNull()
})

test('a session that ended is told, but a page without a sign-in never shows one', () => {
  expect(endSession(answered(signedIn())).message).not.toBeNull()
  const invented = answered({ outcome: 'no-sign-in-needed' })
  expect(endSession(invented)).toEqual(invented)
})

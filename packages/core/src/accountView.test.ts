import { describe, expect, test } from 'vite-plus/test'
import { adoptAccount, NOTHING_IN_ADDRESS, startAccount } from './accountState.ts'
import { buildAccountView, describeSignInRefusal, SIGN_IN_REFUSALS } from './accountView.ts'

test('says in its own words why a sign-in did not work', () => {
  expect(describeSignInRefusal('refused-by-person')).toMatch(/^You refused the access/)
  expect(describeSignInRefusal('not-on-the-list')).toContain('not on the list')
})

test.each(Object.keys(SIGN_IN_REFUSALS))('the code %s fits into an address and has words', (code) => {
  expect(code).toMatch(/^[a-z-]+$/)
  expect(describeSignInRefusal(code)).toMatch(/^[A-Z].*[^.]$/)
})

test.each(['', 'something-else', 'constructor', '__proto__', '<b>refused</b>'])(
  'nothing from the address of the page is shown: "%s"',
  (code) => {
    expect(describeSignInRefusal(code)).toBeNull()
  },
)

const SIGN_IN_NEEDED = { outcome: 'sign-in-needed', label: 'Clients' }
const NOW = new Date('2026-11-20T09:10:00.000Z')
const mailbox = {
  fetchedAt: '2026-11-20T09:00:00.000Z',
  hasMore: false,
  leftOutCount: 0,
  isFetching: false,
  needsSignIn: false,
  problem: null,
  nextFetchAt: null,
}
const see = (answer: object | null, refusalCode: string | null = null, permissionCode: string | null = null) =>
  buildAccountView(
    adoptAccount(startAccount({ refusal: refusalCode, permission: permissionCode }), answer && JSON.stringify(answer)),
    NOW,
  )
const seeMailbox = (change: object, refusalCode: string | null = null) =>
  see(
    {
      outcome: 'signed-in',
      personId: 'id-of-mia',
      address: 'mia@firm.example',
      label: 'Clients',
      mailbox: { ...mailbox, ...change },
    },
    refusalCode,
  )

const plainSignIn = {
  screen: 'sign-in',
  about:
    'Sign in to see who is waiting for your answer. This tool only reads your Gmail, and only the emails with the label “Clients”.',
  notes: [],
}

describe('what the page shows about the sign-in', () => {
  test.each([
    ['ended', 'has ended too'],
    ['stays', 'Remove it at myaccount.google.com/permissions'],
  ])('says what happened to the permission at Google: %s', (permission, words) => {
    expect(see(SIGN_IN_NEEDED, 'no-gmail-permission', permission)).toMatchObject({
      notes: [{ text: expect.stringMatching(/allow it, because .*emails\. The .*[^.]\.$/) }],
    })
    expect(JSON.stringify(see(SIGN_IN_NEEDED, 'no-gmail-permission', permission))).toContain(words)
  })

  test('shows nothing about the permission that is not known, or without a refusal', () => {
    const plain = see(SIGN_IN_NEEDED, 'not-on-the-list')
    expect(see(SIGN_IN_NEEDED, 'not-on-the-list', '<b>stays</b>')).toEqual(plain)
    expect(see(SIGN_IN_NEEDED, null, 'stays')).toEqual(plainSignIn)
  })

  test('says nothing wrong when the server failed after the sign-in was saved', () => {
    expect(describeSignInRefusal('server-problem')).not.toMatch(/saved/)
  })

  test('is nothing when the emails are invented, also after a strange address', () => {
    expect(see({ outcome: 'no-sign-in-needed' }, 'too-late')).toEqual({ screen: 'list', account: null })
  })

  test('is that it waits, and then that the server did not answer', () => {
    expect(buildAccountView(startAccount(NOTHING_IN_ADDRESS), NOW)).toEqual({ screen: 'loading' })
    expect(see(null)).toEqual({ screen: 'failed' })
  })

  test('is the sign-in screen for everybody who is signed out', () => {
    expect(see(SIGN_IN_NEEDED)).toEqual(plainSignIn)
  })

  test.each(Object.entries(SIGN_IN_REFUSALS))('is why the sign-in did not work: %s', (code, text) => {
    expect(see(SIGN_IN_NEEDED, code)).toEqual({
      ...plainSignIn,
      notes: [{ title: 'The sign-in did not work', text: `${text}.` }],
    })
    expect(seeMailbox({}, code)).toMatchObject({ screen: 'list', account: { notes: [{ text: `${text}.` }] } })
  })

  test('is nothing about a refusal that this tool does not know', () => {
    expect(see(SIGN_IN_NEEDED, '<b>unknown</b>')).toEqual(plainSignIn)
  })

  test('is a message while the first emails are fetched, because an empty list would be wrong', () => {
    expect(seeMailbox({ fetchedAt: null, isFetching: true })).toMatchObject({
      screen: 'before-first-fetch',
      message: { title: 'Your emails are being fetched' },
      account: { address: 'mia@firm.example', isFetching: true, canFetch: false },
    })
  })

  test('is what went wrong when the first fetch failed, and a way to try again', () => {
    expect(seeMailbox({ fetchedAt: null, problem: 'Try again later' })).toMatchObject({
      screen: 'before-first-fetch',
      message: { title: 'Your emails were not fetched', text: 'Try again later.' },
      account: { canFetch: true, mustSignIn: false, notes: [] },
    })
    expect(seeMailbox({ fetchedAt: null })).toMatchObject({
      message: { text: expect.stringContaining('Check for new email') },
    })
  })

  test('is the list with the address and the age of the emails', () => {
    expect(seeMailbox({})).toEqual({
      screen: 'list',
      account: {
        personId: 'id-of-mia',
        address: 'mia@firm.example',
        status: 'Emails fetched 10 minutes ago',
        age: 'Fetched 10 minutes ago',
        fetchWait: null,
        isFetching: false,
        isDeleting: false,
        canFetch: true,
        mustSignIn: false,
        notes: [],
      },
    })
    expect(seeMailbox({ isFetching: true })).toMatchObject({
      account: { status: 'Fetching your emails', canFetch: false },
    })
  })

  test.each([
    ['2026-11-20T09:13:10.000Z', 'You can check again in 4 minutes'],
    ['2026-11-20T09:10:20.000Z', 'You can check again in 1 minute'],
    ['2026-11-20T09:10:00.000Z', null],
    ['2026-11-20T09:05:00.000Z', null],
    ['2026-11-20T10:10:00.000Z', null],
  ])('is when the next check is possible, unless the clocks do not fit together: %s', (nextFetchAt, fetchWait) => {
    expect(seeMailbox({ nextFetchAt })).toMatchObject({ account: { canFetch: true, fetchWait } })
  })

  test.each([
    ['2026-11-20T09:09:30.000Z', 'just now'],
    ['2026-11-20T09:12:00.000Z', 'just now'],
    ['2026-11-20T09:09:00.000Z', '1 minute ago'],
    ['2026-11-20T08:10:00.000Z', '1 hour ago'],
    ['2026-11-19T09:10:00.000Z', '1 day ago'],
    ['2026-11-10T09:10:00.000Z', '10 days ago'],
  ])('is the age of emails fetched at %s: %s', (fetchedAt, age) => {
    expect(seeMailbox({ fetchedAt })).toMatchObject({ account: { status: `Emails fetched ${age}` } })
  })

  test('is that a new sign-in is needed, and that the list is from before', () => {
    const lost = { mustSignIn: true, canFetch: false, notes: [{ text: expect.stringContaining('Sign in again') }] }
    expect(seeMailbox({ needsSignIn: true })).toMatchObject({ screen: 'list', account: lost })
    expect(seeMailbox({ needsSignIn: true, problem: 'Sign in again' })).toMatchObject({ account: lost })
  })

  test.each([
    [{ leftOutCount: 1 }, ['1 conversation could not be read']],
    [{ leftOutCount: 3 }, ['3 conversations could not be read']],
    [{ leftOutCount: 3, hasMore: true }, ['more than 200 conversations', '3 conversations could not be read']],
  ])('is one note about the emails that are missing: %o', (missing, words) => {
    const seen = seeMailbox(missing)
    const notes = seen.screen === 'list' ? (seen.account?.notes ?? []) : []
    expect(notes.map(({ title }) => title)).toEqual(['Some emails are missing'])
    for (const word of words) expect(notes[0]?.text).toContain(word)
  })

  test('is that a fetch failed, and that not every email was fetched', () => {
    expect(seeMailbox({ problem: 'Google limits this', hasMore: true })).toMatchObject({
      account: {
        canFetch: true,
        notes: [{ text: expect.stringContaining('Google limits this') }, { text: expect.stringContaining('200') }],
      },
    })
  })
})

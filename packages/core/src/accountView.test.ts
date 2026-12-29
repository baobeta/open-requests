import { describe, expect, test } from 'vite-plus/test'
import { adoptAccount, NOTHING_IN_ADDRESS, startAccount } from './accountState.ts'
import { buildAccountView, describeSignInRefusal, EARLIER_EMAILS, SIGN_IN_REFUSALS } from './accountView.ts'
import { CHECK_NOT_STARTED } from './personFetch.ts'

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

const emailUse = { label: 'Clients', checkEveryMinutes: 15, keepEmailsDays: 90, isSentToClaude: false }
const SIGN_IN_NEEDED = { outcome: 'sign-in-needed', emailUse }
const BACKGROUND =
  'Your emails are checked every 15 minutes in the background, also after you sign out. This stops when you delete your emails here, or after 14 days without a sign-in. A conversation is deleted here 90 days after its last email. While its last email is less than 29 days old, it also leaves when you delete it in Gmail or take its label away.'
const NOW = new Date('2026-11-20T09:10:00.000Z')
const mailbox = {
  fetchedAt: '2026-11-20T09:00:00.000Z',
  hasMore: false,
  leftOutCount: 0,
  isFetching: false,
  needsSignIn: false,
  problem: null,
  nextFetchAt: null,
  isPlanned: true,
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
      emailUse,
      mailbox: { ...mailbox, ...change },
    },
    refusalCode,
  )

const plainSignIn = {
  screen: 'sign-in',
  about: [
    'Sign in to see who is waiting for your answer. This tool only reads your Gmail, and only the emails with the label “Clients”.',
    BACKGROUND,
  ],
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
        status: 'Checked 10 minutes ago',
        background: BACKGROUND,
        fetchWait: null,
        isFetching: false,
        isDeleting: false,
        canFetch: true,
        mustSignIn: false,
        notes: [],
      },
    })
    expect(seeMailbox({ isFetching: true })).toMatchObject({
      account: { status: 'Checking now', canFetch: false },
    })
  })

  test.each([
    ['2026-11-20T09:13:10.000Z', 'The next check can start in 4 minutes'],
    ['2026-11-20T09:10:20.000Z', 'The next check can start in 1 minute'],
    ['2026-11-20T09:10:00.000Z', null],
    ['2026-11-20T09:05:00.000Z', null],
    ['2026-11-20T10:10:00.000Z', null],
  ])('is when the next check is possible, unless the clocks do not fit together: %s', (nextFetchAt, fetchWait) => {
    expect(seeMailbox({ nextFetchAt })).toMatchObject({ account: { canFetch: true, fetchWait } })
  })

  test.each([
    ['2026-11-20T09:10:00.000Z', '2026-11-20T09:15:00.000Z', 'just now. The next check can start in 5 minutes'],
    ['2026-11-20T09:07:30.000Z', '2026-11-20T09:12:30.000Z', '2 minutes ago. The next check can start in 3 minutes'],
  ])(
    'says first that the emails were checked, because the person did not ask for it: %s',
    (fetchedAt, nextFetchAt, words) => {
      expect(seeMailbox({ fetchedAt, nextFetchAt })).toMatchObject({
        account: { fetchWait: `Checked ${words}` },
      })
    },
  )

  test.each([
    ['2026-11-20T09:09:30.000Z', 'just now'],
    ['2026-11-20T09:12:00.000Z', 'just now'],
    ['2026-11-20T09:09:00.000Z', '1 minute ago'],
    ['2026-11-20T08:10:00.000Z', '1 hour ago'],
    ['2026-11-19T09:10:00.000Z', '1 day ago'],
    ['2026-11-10T09:10:00.000Z', '10 days ago'],
  ])('is the age of emails checked at %s: %s', (fetchedAt, age) => {
    expect(seeMailbox({ fetchedAt })).toMatchObject({ account: { status: `Checked ${age}` } })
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

  test('is on the sign-in screen that the emails go to Claude, when they do', () => {
    const seen = see({ outcome: 'sign-in-needed', emailUse: { ...emailUse, isSentToClaude: true } })
    expect(seen).toMatchObject({ about: [...plainSignIn.about, expect.stringMatching(/sent to Claude.*Anthropic/)] })
  })

  test('is that nothing is checked in the background until the person signs in again', () => {
    expect(seeMailbox({ needsSignIn: true })).toMatchObject({
      account: {
        background:
          'Your emails are not checked until you sign in again. A conversation is deleted here 90 days after its last email. While its last email is less than 29 days old, it also leaves when you delete it in Gmail or take its label away.',
      },
    })
  })

  test('is why the checks in the background have stopped, and what to do, and not that they go on', () => {
    expect(
      seeMailbox({ isPlanned: false, problem: 'Your firm does not allow this. Ask the administrator' }),
    ).toMatchObject({
      account: {
        background:
          'The checks in the background have stopped. Your firm does not allow this. Ask the administrator. After that, choose “Check for new email”, and the checks go on. A conversation is deleted here 90 days after its last email. While its last email is less than 29 days old, it also leaves when you delete it in Gmail or take its label away.',
      },
    })
    expect(seeMailbox({ isPlanned: false })).toMatchObject({
      account: {
        background:
          'The checks in the background have stopped. Sign out and sign in again, and they go on. A conversation is deleted here 90 days after its last email. While its last email is less than 29 days old, it also leaves when you delete it in Gmail or take its label away.',
      },
    })
  })

  test('is that nobody checks the emails now, without a way to try again that could not work', () => {
    expect(seeMailbox({ problem: CHECK_NOT_STARTED })).toMatchObject({
      account: {
        notes: [
          {
            title: 'New emails are not checked at the moment',
            text: `${CHECK_NOT_STARTED}. ${EARLIER_EMAILS}`,
            isInformation: true,
          },
        ],
      },
    })
    expect(JSON.stringify(seeMailbox({ problem: CHECK_NOT_STARTED }))).not.toContain('canTryAgain')
    expect(seeMailbox({ problem: CHECK_NOT_STARTED })).toMatchObject({
      account: {
        background:
          'Your emails are not checked in the background at the moment. Old conversations are not deleted either until the checks go on.',
      },
    })
  })

  test('is a problem that a new sign-in solves, with no other way to try again', () => {
    const seen = seeMailbox({ needsSignIn: true, problem: 'Sign in again' })
    expect(seen).toMatchObject({ account: { notes: [{ title: 'New emails cannot be checked' }] } })
    expect(JSON.stringify(seen)).not.toContain('canTryAgain')
  })

  test('is that the last check failed, and that not every email was fetched', () => {
    expect(seeMailbox({ problem: 'Google limits this', hasMore: true })).toMatchObject({
      account: {
        canFetch: true,
        notes: [
          {
            title: 'The last check did not work',
            text: 'Google limits this. The list shows the emails from before.',
            isInformation: true,
            canTryAgain: true,
          },
          { text: expect.stringContaining('200') },
        ],
      },
    })
  })
})

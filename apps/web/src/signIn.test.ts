import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { Window as BrowserWindow } from 'happy-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { needSignIn, type AccountAnswer, type MailboxState } from '@open-requests/core/accountMessages'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import {
  ACCOUNT_PATH,
  DRAFTS_PATH,
  FETCH_PATH,
  LIST_PATH,
  MARKS_PATH,
  OTHER_PERSON,
  SESSION_PATH,
  SHOWN_PERSON_HEADER,
  SIGN_IN_PATH,
  SIGN_OUT_PATH,
} from '@open-requests/core/localServer'
import { buildPageList, type PageList } from '@open-requests/core/pageList'
import App from './App.vue'

const { mia, anna } = inventedPeople
const { happyDOM: browser } = window as unknown as Pick<BrowserWindow, 'happyDOM'>

const emailUse = { label: 'Clients', checkEveryMinutes: 15, keepEmailsDays: 90, isSentToClaude: false }
const SIGN_IN_NEEDED = needSignIn(emailUse)
const NOW = new Date('2026-11-20T09:10:00.000Z')
const LONGEST_PAUSE_BETWEEN_QUESTIONS = 5_000
const LONG_FIRST_FETCH = 12 * 60_000
const SCREENS = { computer: 1440, tablet: 1024, phone: 390 }
const VISIT = 'When is the visit?'
const FENCE = 'How high is the fence?'

const listOf = (...quotes: string[]): PageList =>
  buildPageList(
    quotes.map((quote, index) => {
      const id = `question-${index}`
      const { thread } = makeCase(id, 'direct', 'Solar A', [
        { day: `2026-11-0${index + 2}`, from: anna, to: [mia], body: quote },
      ])
      return { thread, answer: { outcome: 'checked', found: [{ emailId: `${id}-1`, quote, status: 'open' }] } }
    }),
    {
      finder: { kind: 'rules' },
      mailboxName: 'Gmail of mia@firm.example, label Clients',
      projects: [],
      now: NOW,
      ownMail: {
        label: 'Clients',
        fetchedAt: NOW.toISOString(),
        leftOutCount: 0,
        withoutTextCount: 0,
        keepEmailsDays: 90,
      },
    },
  )

const signedIn = (mailbox: Partial<MailboxState> = {}): AccountAnswer => ({
  outcome: 'signed-in',
  personId: 'id-of-mia',
  address: 'mia@firm.example',
  emailUse,
  mailbox: {
    fetchedAt: '2026-11-20T09:00:00.000Z',
    hasMore: false,
    leftOutCount: 0,
    isFetching: false,
    needsSignIn: false,
    problem: null,
    nextFetchAt: null,
    isPlanned: true,
    ...mailbox,
  },
})

let page: VueWrapper
let answers: Record<string, unknown>
let slowAnswers: Record<string, Promise<Response>>
let asked: string[]
let shownPersons: Record<string, string | null>

const answerRequest = async (path: string, { method = 'GET', headers }: RequestInit = {}): Promise<Response> => {
  const request = method === 'GET' ? path : `${method} ${path}`
  asked.push(request)
  shownPersons[request] = new Headers(headers).get(SHOWN_PERSON_HEADER)
  if (method !== 'GET' && new Headers(headers).get('Content-Type') !== 'application/json')
    return new Response('', { status: 415 })
  const answer = slowAnswers[request] ? await slowAnswers[request] : answers[request]
  if (answer instanceof Response) return answer.clone()
  return answer === undefined ? new Response('', { status: 500 }) : new Response(JSON.stringify(answer))
}

const openPage = async (screen: keyof typeof SCREENS = 'computer') => {
  browser.setViewport({ width: SCREENS[screen], height: 900 })
  page = mount(App, { attachTo: document.body })
  await flushPromises()
}

const waitForThePage = async () => {
  await vi.advanceTimersByTimeAsync(LONGEST_PAUSE_BETWEEN_QUESTIONS)
  await flushPromises()
}

const comeBackToTheWindow = async () => {
  window.dispatchEvent(new Event('blur'))
  await flushPromises()
  window.dispatchEvent(new Event('focus'))
  await flushPromises()
}

const text = (): string => document.body.textContent ?? ''
const countAsked = (request: string): number => asked.filter((one) => one === request).length

const findByName = (name: string): HTMLElement => {
  const elements = ['[role="menuitem"]', 'button, a'].flatMap((kind) => [
    ...document.querySelectorAll<HTMLElement>(kind),
  ])
  const element = elements.find((one) => (one.getAttribute('aria-label') ?? one.textContent ?? '').includes(name))
  if (!element) throw new Error(`Nothing called “${name}”`)
  return element
}

const press = async (element: HTMLElement, key: string) => {
  element.focus()
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  await flushPromises()
}

const openMenu = () => press(findByName('mia@firm.example'), 'Enter')

const choose = async (name: string) => {
  findByName(name).click()
  await flushPromises()
}

const findSignIn = (): HTMLAnchorElement | null => document.querySelector(`a[href="${SIGN_IN_PATH}"]`)

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  localStorage.clear()
  history.replaceState(null, '', '/')
  asked = []
  slowAnswers = {}
  shownPersons = {}
  answers = {
    [SESSION_PATH]: signedIn(),
    [LIST_PATH]: listOf(VISIT),
    [DRAFTS_PATH]: { outcome: 'read', drafts: [], unlistedCount: 0 },
    [MARKS_PATH]: { outcome: 'read', marks: {} },
  }
  vi.stubGlobal('fetch', answerRequest)
})

afterEach(() => {
  page.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('a person who is signed out', () => {
  beforeEach(() => {
    answers[SESSION_PATH] = SIGN_IN_NEEDED
  })

  test('sees one way to sign in, and that the tool only reads the emails with one label', async () => {
    await openPage()
    expect(document.querySelectorAll('a, button')).toHaveLength(1)
    expect(findSignIn()?.querySelector('img')?.getAttribute('alt')).toBe('Sign in with Google')
    expect(document.querySelector('h1')?.textContent).toContain('Open requests')
    expect(text()).toMatch(/only reads.*label “Clients”/)
    expect(text()).toContain('checked every 15 minutes in the background, also after you sign out')
    expect(text()).toContain(
      'A conversation is deleted here 90 days after its last email. While its last email is less than 29 days old, it also leaves when you delete it in Gmail or take its label away.',
    )
    expect(asked).toEqual([SESSION_PATH])
    expect(document.activeElement).toBe(document.body)
    expect(document.title).toBe('Open requests')
  })

  test('sees why the sign-in did not work, once, and never the words of the address', async () => {
    history.replaceState(null, '', '/?sign-in=not-on-the-list&permission=stays')
    await openPage()
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('not on the list')
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('still at Google')
    await flushPromises()
    expect(location.search).toBe('')
    page.unmount()
    history.replaceState(null, '', '/?sign-in=<img src=x>')
    await openPage()
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(text()).not.toContain('<img')
  })
})

describe('a person who signed in', () => {
  test.each(['computer', 'tablet', 'phone'] as const)(
    'sees the own list, the address and the age of the emails on a %s',
    async (screen) => {
      await openPage(screen)
      expect(text()).toContain(VISIT)
      expect(findByName('mia@firm.example')).toBeTruthy()
      await openMenu()
      expect(document.querySelector('[role="menu"]')?.textContent).toContain('Checked 10 minutes ago')
      expect(document.querySelector('[role="menu"]')?.textContent).toContain('every 15 minutes in the background')
      expect([...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim())).toEqual([
        'Check for new email',
        'Sign out',
        'Delete my emails and sign out',
      ])
      expect(findSignIn()).toBeNull()
    },
  )

  test('waits for the first emails without an empty list, and then sees the list by itself', async () => {
    answers[SESSION_PATH] = signedIn({ fetchedAt: null, isFetching: true })
    await openPage()
    expect(document.querySelector('[role="status"]')?.textContent).toContain('Your emails are being fetched')
    expect(countAsked(LIST_PATH)).toBe(0)
    await waitForThePage()
    expect(text()).not.toContain(VISIT)
    answers[SESSION_PATH] = signedIn()
    await waitForThePage()
    expect(text()).toContain(VISIT)
    const questions = countAsked(SESSION_PATH)
    await waitForThePage()
    expect(countAsked(SESSION_PATH)).toBe(questions)
  })

  test('sees the list by itself also when the first fetch takes long and nobody touches the page', async () => {
    answers[SESSION_PATH] = signedIn({ fetchedAt: null, isFetching: true })
    await openPage()
    await vi.advanceTimersByTimeAsync(LONG_FIRST_FETCH)
    answers[SESSION_PATH] = signedIn()
    await waitForThePage()
    expect(text()).toContain(VISIT)
  })

  test('can check for new email, goes on working, and sees the new list by itself', async () => {
    await openPage()
    answers[`POST ${FETCH_PATH}`] = { outcome: 'started' }
    answers[SESSION_PATH] = signedIn({ isFetching: true })
    await openMenu()
    await choose('Check for new email')
    expect(text()).toContain(VISIT)
    answers[SESSION_PATH] = signedIn({ fetchedAt: '2026-11-20T09:10:02.000Z' })
    answers[LIST_PATH] = listOf(VISIT, FENCE)
    await waitForThePage()
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
    expect(document.querySelector('#question-title')?.textContent).toContain(VISIT)
  })

  test('learns that no email has the label yet, and can check again there', async () => {
    answers[LIST_PATH] = listOf()
    answers[`POST ${FETCH_PATH}`] = { outcome: 'started' }
    await openPage()
    expect(text()).toContain('No emails have the label “Clients” yet')
    expect(text()).not.toContain('nothing to do')
    await choose('Check for new email')
    expect(countAsked(`POST ${FETCH_PATH}`)).toBe(1)
  })

  test('sees why no new fetch was started', async () => {
    await openPage()
    answers[`POST ${FETCH_PATH}`] = { outcome: 'not-started', reason: 'Checked less than 5 minutes ago' }
    await openMenu()
    await choose('Check for new email')
    const statuses = [...document.querySelectorAll('[role="status"]')].map(({ textContent }) => textContent)
    expect(statuses).toContainEqual(expect.stringContaining('Checked less than 5 minutes ago'))
    expect(document.querySelector('[role="alert"]')).toBeNull()
  })

  test('hears the age of the emails with the button of the account menu', async () => {
    await openPage()
    const descriptionId = findByName('mia@firm.example').getAttribute('aria-describedby') ?? ''
    expect(document.getElementById(descriptionId)?.textContent).toContain('Checked 10 minutes ago')
  })

  test('sees the age of the list beside its title, and can check for new email there', async () => {
    await openPage()
    const place = document.querySelector('section[aria-labelledby="list-title"]')
    expect(place?.textContent).toContain('Checked 10 minutes ago')
    answers[`POST ${FETCH_PATH}`] = { outcome: 'started' }
    place?.querySelector<HTMLElement>('button[aria-label="Check for new email"]')?.click()
    await flushPromises()
    expect(countAsked(`POST ${FETCH_PATH}`)).toBe(1)
    expect(place?.textContent).toContain('Checking now')
  })

  test('sees when the next check is possible, and nothing is sent before', async () => {
    answers[SESSION_PATH] = signedIn({
      fetchedAt: '2026-11-20T09:08:30.000Z',
      nextFetchAt: '2026-11-20T09:13:30.000Z',
    })
    await openPage()
    const refresh = findByName('Check for new email')
    expect(refresh.getAttribute('aria-disabled')).toBe('true')
    const words = 'Checked 1 minute ago. The next check can start in 4 minutes'
    expect(refresh.title).toBe(words)
    refresh.click()
    await openMenu()
    const entry = document.querySelector('[role="menuitem"]')
    expect(entry?.getAttribute('aria-disabled')).toBe('true')
    expect(entry?.textContent).toContain(words)
    expect(countAsked(`POST ${FETCH_PATH}`)).toBe(0)
  })

  test('sees the same beside every other button for new email', async () => {
    const nextFetchAt = '2026-11-20T09:10:40.000Z'
    answers[LIST_PATH] = listOf()
    answers[SESSION_PATH] = signedIn({ nextFetchAt })
    await openPage()
    expect(text()).toContain('The next check can start in 1 minute')
    page.unmount()
    answers[SESSION_PATH] = signedIn({ fetchedAt: null, problem: 'Google could not be reached', nextFetchAt })
    await openPage()
    expect(text()).toContain('The next check can start in 1 minute')
    findByName('Check for new email').click()
    await flushPromises()
    expect(countAsked(`POST ${FETCH_PATH}`)).toBe(0)
  })

  test('sees that a fetch runs already, and the new list when it is done', async () => {
    await openPage()
    answers[`POST ${FETCH_PATH}`] = { outcome: 'not-started', reason: 'Your emails are being checked already' }
    answers[SESSION_PATH] = signedIn({ isFetching: true })
    await openMenu()
    await choose('Check for new email')
    expect(text()).not.toContain('No new check was started')
    answers[SESSION_PATH] = signedIn({ fetchedAt: '2026-11-20T09:10:02.000Z' })
    answers[LIST_PATH] = listOf(VISIT, FENCE)
    await waitForThePage()
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
  })

  test('can click twice for the first fetch and still sees only that it runs', async () => {
    answers[SESSION_PATH] = signedIn({ fetchedAt: null, problem: 'Google could not be reached' })
    await openPage()
    const button = findByName('Check for new email')
    answers[`POST ${FETCH_PATH}`] = { outcome: 'started' }
    button.click()
    answers[SESSION_PATH] = signedIn({ fetchedAt: null, isFetching: true })
    await Promise.resolve()
    answers[`POST ${FETCH_PATH}`] = { outcome: 'not-started', reason: 'Your emails are being checked already' }
    button.click()
    await flushPromises()
    expect(text()).toContain('Your emails are being fetched')
    expect(text()).not.toContain('No new check was started')
  })

  test('can sign in again when Google does not accept the sign-in any more, and keeps the earlier list', async () => {
    answers[SESSION_PATH] = signedIn({ needsSignIn: true })
    await openPage()
    expect(text()).toContain('Sign in again')
    expect(text()).toContain(VISIT)
    expect(findSignIn()).not.toBeNull()
    expect(text()).not.toContain('Try again')
    await openMenu()
    expect(findByName('Check for new email').getAttribute('aria-disabled')).toBe('true')
  })

  test('sees the choices that others made in the meantime together with the new list', async () => {
    await openPage()
    answers[`POST ${FETCH_PATH}`] = { outcome: 'started' }
    await openMenu()
    await choose('Check for new email')
    answers[SESSION_PATH] = signedIn({ fetchedAt: '2026-11-20T09:10:02.000Z' })
    answers[LIST_PATH] = listOf(VISIT, FENCE)
    const [visit] = listOf(VISIT).items
    const answered = { mark: { kind: 'answered' }, version: 1, changedAt: '2026-11-20T09:10:01.000Z' }
    answers[MARKS_PATH] = { outcome: 'read', marks: { [visit?.id ?? '']: answered } }
    await waitForThePage()
    const rows = [...document.querySelectorAll('[role="option"]')].map((row) => row.textContent)
    expect(rows).toEqual([expect.stringContaining(FENCE)])
  })

  test('learns before the first fetch, too, that a sign-out did not work', async () => {
    answers[SESSION_PATH] = signedIn({ fetchedAt: null, isFetching: true })
    await openPage()
    await openMenu()
    await choose('Sign out')
    expect(text()).toContain('You are still signed in')
    expect(text()).toContain('Your emails are being fetched')
  })

  test('can try again when the first fetch failed', async () => {
    answers[SESSION_PATH] = signedIn({ fetchedAt: null, problem: 'Google could not be reached' })
    await openPage()
    expect(text()).toContain('Google could not be reached')
    answers[`POST ${FETCH_PATH}`] = { outcome: 'started' }
    answers[SESSION_PATH] = signedIn({ fetchedAt: null, isFetching: true })
    await choose('Check for new email')
    expect(document.querySelector('[role="status"]')?.textContent).toContain('Your emails are being fetched')
  })

  test('can sign out, and nothing of the list stays on the page', async () => {
    await openPage()
    answers[`POST ${SIGN_OUT_PATH}`] = SIGN_IN_NEEDED
    await openMenu()
    await choose('Sign out')
    expect(findSignIn()).not.toBeNull()
    expect(document.activeElement).toBe(document.querySelector('h1'))
    expect(document.documentElement.outerHTML).not.toContain(VISIT)
    expect(document.title).toBe('Open requests')
  })

  test('stays signed in when the server did not sign out', async () => {
    await openPage()
    await openMenu()
    await choose('Sign out')
    expect(text()).toContain('You are still signed in')
    expect(text()).toContain(VISIT)
  })
})

describe('a check that failed in the background', () => {
  beforeEach(() => {
    answers[SESSION_PATH] = signedIn({ problem: 'Google could not be reached' })
  })
  const findNote = () =>
    [...document.querySelectorAll('[role="status"]')].find(({ textContent }) => textContent.includes('last check'))

  test('is a quiet note over the list, with a way to try again', async () => {
    await openPage()
    expect(text()).toContain(VISIT)
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(findNote()?.textContent).toContain('The last check did not work')
    answers[`POST ${FETCH_PATH}`] = { outcome: 'started' }
    findNote()?.querySelector('button')?.click()
    await flushPromises()
    expect(countAsked(`POST ${FETCH_PATH}`)).toBe(1)
    expect(findNote()).toBeUndefined()
    expect(text()).toContain('Checking now')
  })

  test('says when the next try is possible', async () => {
    answers[SESSION_PATH] = signedIn({ problem: 'Google limits this', nextFetchAt: '2026-11-20T09:10:40.000Z' })
    await openPage()
    expect(findNote()?.querySelector('button')?.getAttribute('aria-disabled')).toBe('true')
    expect(findNote()?.textContent).toContain('The next check can start in 1 minute')
  })
})

describe('new emails that a check in the background found', () => {
  const PAUSE_BETWEEN_LOOKS = 60_000
  const TIME_WITHOUT_USE = 5 * PAUSE_BETWEEN_LOOKS

  const passTime = async (milliseconds: number) => {
    await vi.advanceTimersByTimeAsync(milliseconds)
    await flushPromises()
  }

  const findOnServer = () => {
    answers[SESSION_PATH] = signedIn({ fetchedAt: '2026-11-20T09:10:30.000Z' })
    answers[LIST_PATH] = listOf(VISIT, FENCE)
  }

  test('appear in the open page without a click', async () => {
    await openPage()
    findOnServer()
    await passTime(PAUSE_BETWEEN_LOOKS)
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
    expect(document.querySelector('#question-title')?.textContent).toContain(VISIT)
    expect(countAsked(`POST ${FETCH_PATH}`)).toBe(0)
  })

  const NEW_QUESTION = '1 new question since you opened this page'
  const findPlacesForNews = () => [...document.querySelectorAll('[role="status"]')]
  const findOpenQuestion = () => document.querySelector('#question-title')

  test('are said above the list, and Show opens the new question', async () => {
    await openPage()
    const placesBefore = findPlacesForNews()
    findOnServer()
    await passTime(PAUSE_BETWEEN_LOOKS)
    const place = findPlacesForNews().find(({ textContent }) => textContent === NEW_QUESTION)
    expect(placesBefore).toContain(place)
    expect(findOpenQuestion()?.textContent).toContain(VISIT)
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    await choose('Show the new question')
    expect(findOpenQuestion()?.textContent).toContain(FENCE)
    expect(scroll.mock.contexts).toContain(document.querySelector('[role="option"][aria-selected="true"]'))
    expect(document.activeElement).toBe(findOpenQuestion())
    expect(text()).not.toContain(NEW_QUESTION)
  })

  test('never move the list or the focus of a person who is reading', async () => {
    await openPage()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    findOnServer()
    await passTime(PAUSE_BETWEEN_LOOKS)
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
    expect(scroll).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(document.body)
  })

  test('are not said any more after the person hides the note', async () => {
    await openPage()
    findOnServer()
    await passTime(PAUSE_BETWEEN_LOOKS)
    const hide = findByName('Hide this note')
    hide.focus()
    hide.click()
    await flushPromises()
    expect(document.activeElement).toBe(findOpenQuestion())
    expect(text()).not.toContain(NEW_QUESTION)
    expect(findOpenQuestion()?.textContent).toContain(VISIT)
  })

  test('are not looked for while nobody uses the page, so the session can end, and at once afterwards', async () => {
    await openPage()
    await passTime(TIME_WITHOUT_USE)
    const questions = countAsked(SESSION_PATH)
    await passTime(TIME_WITHOUT_USE)
    expect(countAsked(SESSION_PATH)).toBe(questions)
    findOnServer()
    window.dispatchEvent(new Event('mousemove'))
    await flushPromises()
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
  })

  test('are not asked for every 2 seconds while a check runs and nobody uses the page', async () => {
    answers[SESSION_PATH] = signedIn({ isFetching: true })
    await openPage()
    await passTime(TIME_WITHOUT_USE)
    const questions = countAsked(SESSION_PATH)
    expect(questions).toBeGreaterThan(100)
    await passTime(TIME_WITHOUT_USE)
    expect(countAsked(SESSION_PATH)).toBe(questions)
    findOnServer()
    window.dispatchEvent(new Event('mousemove'))
    await flushPromises()
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
  })

  test('are not looked for in a hidden window', async () => {
    await openPage()
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    const questions = countAsked(SESSION_PATH)
    await passTime(PAUSE_BETWEEN_LOOKS)
    expect(countAsked(SESSION_PATH)).toBe(questions)
    visibility.mockRestore()
  })

  test('are not looked for on the sign-in screen', async () => {
    answers[SESSION_PATH] = SIGN_IN_NEEDED
    await openPage()
    await passTime(PAUSE_BETWEEN_LOOKS)
    expect(countAsked(SESSION_PATH)).toBe(1)
  })
})

describe('an answer that comes late', () => {
  const answerSlowly = (request: string) => {
    let answer: (content: unknown) => void = () => {}
    slowAnswers[request] = new Promise((resolve) => {
      answer = (content) => resolve(new Response(JSON.stringify(content)))
    })
    return async (content: unknown) => {
      answer(content)
      await flushPromises()
    }
  }

  test('about the state does not bring back a person who signed out in the meantime', async () => {
    await openPage()
    const answerState = answerSlowly(SESSION_PATH)
    await comeBackToTheWindow()
    answers[`POST ${SIGN_OUT_PATH}`] = SIGN_IN_NEEDED
    await openMenu()
    await choose('Sign out')
    await answerState(signedIn())
    expect(findSignIn()).not.toBeNull()
    expect(text()).not.toContain('mia@firm.example')
  })

  test('with an old list does not replace the new one', async () => {
    const answerFirstList = answerSlowly(LIST_PATH)
    await openPage()
    delete slowAnswers[LIST_PATH]
    answers[SESSION_PATH] = signedIn({ fetchedAt: '2026-11-20T09:10:02.000Z' })
    answers[LIST_PATH] = listOf(VISIT, FENCE)
    await comeBackToTheWindow()
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
    await answerFirstList(listOf(VISIT))
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
  })
})

describe('a page that is not needed any more', () => {
  test('stops asking for a running fetch after the person signed out', async () => {
    answers[SESSION_PATH] = signedIn({ isFetching: true })
    await openPage()
    answers[`POST ${SIGN_OUT_PATH}`] = SIGN_IN_NEEDED
    await openMenu()
    await choose('Sign out')
    const questions = countAsked(SESSION_PATH)
    await waitForThePage()
    expect(countAsked(SESSION_PATH)).toBe(questions)
  })

  test('does not listen after it was closed', async () => {
    await openPage()
    page.unmount()
    await openPage()
    answers[`POST ${FETCH_PATH}`] = new Response(OTHER_PERSON.text, { status: OTHER_PERSON.status })
    await openMenu()
    const questions = countAsked(SESSION_PATH)
    await choose('Check for new email')
    expect(countAsked(SESSION_PATH)).toBe(questions + 1)
  })
})

describe('a list that cannot be loaded', () => {
  const MISSING = 'Some of your fetched emails are missing. Check for new email to fetch them again'

  test('leaves the menu with the address, and can be tried again', async () => {
    delete answers[LIST_PATH]
    await openPage()
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('The list did not load')
    expect(text()).not.toMatch(/vp run|terminal/)
    await openMenu()
    expect(findByName('Sign out')).toBeTruthy()
    expect(findByName('Delete my emails and sign out')).toBeTruthy()
    await press(findByName('Sign out'), 'Escape')
    answers[LIST_PATH] = listOf(VISIT)
    await choose('Try again')
    expect(text()).toContain(VISIT)
    expect(document.activeElement?.id).toBe('list-title')
  })

  test('says how missing emails come back, with a button for it', async () => {
    answers[LIST_PATH] = new Response(MISSING, { status: 410 })
    answers[`POST ${FETCH_PATH}`] = { outcome: 'started' }
    await openPage()
    expect(text()).toContain(MISSING)
    await choose('Check for new email')
    expect(countAsked(`POST ${FETCH_PATH}`)).toBe(1)
    answers[SESSION_PATH] = signedIn({ fetchedAt: '2026-11-20T09:10:02.000Z' })
    answers[LIST_PATH] = listOf(VISIT)
    await waitForThePage()
    expect(text()).toContain(VISIT)
    expect(text()).not.toContain('did not load')
  })

  test('keeps the list from before, and says so', async () => {
    await openPage()
    answers[`POST ${FETCH_PATH}`] = { outcome: 'started' }
    await openMenu()
    await choose('Check for new email')
    answers[SESSION_PATH] = signedIn({ fetchedAt: '2026-11-20T09:10:02.000Z' })
    delete answers[LIST_PATH]
    await waitForThePage()
    expect(text()).toContain(VISIT)
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('The new list did not load')
    answers[LIST_PATH] = listOf(VISIT, FENCE)
    await choose('Try again')
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2)
    expect(text()).not.toContain('did not load')
  })
})

describe('every page without a list', () => {
  test.each([
    ['while the first emails are fetched', () => signedIn({ fetchedAt: null, isFetching: true })],
    ['after the first fetch failed', () => signedIn({ fetchedAt: null, problem: 'Google could not be reached' })],
    ['when a new sign-in is needed', () => signedIn({ fetchedAt: null, needsSignIn: true })],
    ['when the list did not load', () => signedIn()],
  ])('has the same header as the list, %s', async (_name, answer) => {
    await openPage()
    const headerOfTheList = document.querySelector('header')?.className
    page.unmount()
    answers[SESSION_PATH] = answer()
    delete answers[LIST_PATH]
    await openPage()
    const header = document.querySelector('header')
    expect(header?.className).toBe(headerOfTheList)
    expect(header?.textContent).toContain('Open requests')
    expect(header?.contains(findByName('mia@firm.example'))).toBe(true)
    expect(document.querySelectorAll('main, h1')).toHaveLength(2)
  })
})

describe('deleting the emails', () => {
  const askToDelete = async () => {
    await openPage()
    answers[`DELETE ${ACCOUNT_PATH}`] = { outcome: 'deleted', notice: null }
    await openMenu()
    await choose('Delete my emails and sign out')
  }

  test('asks once, and does nothing when the person changes their mind', async () => {
    await askToDelete()
    const question = document.querySelector('[role="alertdialog"]')
    expect(question?.textContent).toContain('Your emails in Gmail stay')
    expect(document.activeElement).toBe(findByName('Keep everything'))
    expect(findByName('Delete and sign out').className).toContain('bg-long-wait')
    expect(findByName('Keep everything').className).not.toContain('bg-long-wait')
    expect(countAsked(`DELETE ${ACCOUNT_PATH}`)).toBe(0)
    await choose('Keep everything')
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(document.activeElement).toBe(findByName('mia@firm.example'))
    expect(countAsked(`DELETE ${ACCOUNT_PATH}`)).toBe(0)
    expect(text()).toContain(VISIT)
  })

  test('goes back to the menu button with Escape', async () => {
    await askToDelete()
    await press(findByName('Keep everything'), 'Escape')
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(document.activeElement).toBe(findByName('mia@firm.example'))
  })

  test('shows that it runs, and cannot be started twice or left before the answer', async () => {
    await askToDelete()
    let answerDeletion: (answer: Response) => void = () => {}
    slowAnswers[`DELETE ${ACCOUNT_PATH}`] = new Promise((resolve) => (answerDeletion = resolve))
    const button = findByName('Delete and sign out')
    button.click()
    button.click()
    await flushPromises()
    const question = document.querySelector('[role="alertdialog"]')
    expect(question?.querySelector('[role="status"]')?.textContent).toContain('Your emails are being deleted')
    expect([...(question?.querySelectorAll('button') ?? [])].filter((button) => !button.disabled)).toEqual([])
    await press(question as HTMLElement, 'Escape')
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
    expect(countAsked(`DELETE ${ACCOUNT_PATH}`)).toBe(1)
    answerDeletion(new Response('', { status: 500 }))
    await flushPromises()
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(text()).toContain('Your emails were not deleted')
    expect(text()).toContain(VISIT)
    expect(document.activeElement).toBe(findByName('mia@firm.example'))
  })

  test('ends on the sign-in screen, which says what was done', async () => {
    await askToDelete()
    await choose('Delete and sign out')
    expect(countAsked(`DELETE ${ACCOUNT_PATH}`)).toBe(1)
    expect(findSignIn()).not.toBeNull()
    expect(document.activeElement).toBe(document.querySelector('h1'))
    expect(document.querySelector('[role="status"]')?.textContent).toContain('Your emails are deleted')
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(text()).toContain('label “Clients”')
    expect(document.documentElement.outerHTML).not.toContain(VISIT)
  })

  test('while a fetch runs never looks like a session that ended in another window', async () => {
    answers[SESSION_PATH] = signedIn({ isFetching: true })
    await askToDelete()
    let answerDeletion: (answer: Response) => void = () => {}
    slowAnswers[`DELETE ${ACCOUNT_PATH}`] = new Promise((resolve) => (answerDeletion = resolve))
    await choose('Delete and sign out')
    answers[SESSION_PATH] = SIGN_IN_NEEDED
    const questions = countAsked(SESSION_PATH)
    await waitForThePage()
    await comeBackToTheWindow()
    expect(countAsked(SESSION_PATH)).toBe(questions)
    expect(text()).not.toContain('You are signed out')
    answerDeletion(new Response(JSON.stringify({ outcome: 'deleted', notice: null })))
    await flushPromises()
    expect(text()).toContain('Your emails are deleted')
  })

  test.each([
    ['were deleted', () => SIGN_IN_NEEDED, 'Your emails are deleted'],
    ['were not deleted', () => signedIn(), 'Your emails were not deleted'],
  ])('asks the server when the answer was lost, and says that they %s', async (_name, state, words) => {
    await askToDelete()
    slowAnswers[`DELETE ${ACCOUNT_PATH}`] = Promise.reject(new TypeError('The connection was lost'))
    answers[SESSION_PATH] = state()
    const questions = countAsked(SESSION_PATH)
    await choose('Delete and sign out')
    expect(countAsked(SESSION_PATH)).toBe(questions + 1)
    expect(text()).toContain(words)
    expect(text()).not.toMatch(/not known|You are signed out|Nothing was deleted/)
  })

  test('says when the permission at Google must be removed by hand', async () => {
    await askToDelete()
    answers[`DELETE ${ACCOUNT_PATH}`] = { outcome: 'deleted', notice: 'Remove it at myaccount.google.com/permissions' }
    await choose('Delete and sign out')
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('myaccount.google.com/permissions')
  })
})

describe('when somebody else signed in in the same browser', () => {
  const otherPerson = () => new Response(OTHER_PERSON.text, { status: OTHER_PERSON.status })

  const signInAsTom = () => {
    answers[SESSION_PATH] = { ...signedIn(), personId: 'id-of-tom', address: 'tom@firm.example' }
    answers[LIST_PATH] = { ...listOf(FENCE), mailboxName: 'Gmail of tom@firm.example, label Clients' }
  }

  const expectPageOfTom = () => {
    expect(text()).toContain('Somebody else signed in in this browser')
    expect(findByName('tom@firm.example')).toBeTruthy()
    expect(text()).toContain(FENCE)
    expect(document.documentElement.outerHTML).not.toContain(VISIT)
    expect(document.documentElement.outerHTML).not.toContain('mia@firm.example')
  }

  test('the page notices it when the person comes back to the window', async () => {
    await openPage()
    signInAsTom()
    await comeBackToTheWindow()
    expectPageOfTom()
    expect(shownPersons[LIST_PATH]).toBe('id-of-tom')
    expect(text()).not.toContain('Nothing was changed')
  })

  test.each([
    ['the list', LIST_PATH],
    ['the marks', MARKS_PATH],
  ])('the page speaks of no click when only %s was refused, which loads by itself', async (_name, path) => {
    signInAsTom()
    const stateOfTom = answers[SESSION_PATH]
    const ofTom = answers[path]
    answers[SESSION_PATH] = signedIn()
    answers[path] = otherPerson()
    const answerTheRest = vi.fn(answerRequest).mockImplementation(async (asking, options) => {
      const answer = await answerRequest(asking, options)
      if (asking === path) {
        answers[SESSION_PATH] = stateOfTom
        answers[path] = ofTom
      }
      return answer
    })
    vi.stubGlobal('fetch', answerTheRest)
    await openPage()
    expect(text()).toContain('Somebody else signed in in this browser')
    expect(text()).not.toContain('Nothing was changed')
  })

  test('nothing is loaded again when it is still the same person', async () => {
    await openPage()
    await comeBackToTheWindow()
    expect(countAsked(LIST_PATH)).toBe(1)
    expect(text()).not.toContain('Somebody else')
  })

  test.each([
    ['check for new email', `POST ${FETCH_PATH}`, ['Check for new email']],
    ['sign out', `POST ${SIGN_OUT_PATH}`, ['Sign out']],
    ['delete', `DELETE ${ACCOUNT_PATH}`, ['Delete my emails and sign out', 'Delete and sign out']],
  ])('a click on “%s” does nothing to the other one, and the page says so', async (_name, request, clicks) => {
    await openPage()
    signInAsTom()
    answers[request] = otherPerson()
    await openMenu()
    for (const click of clicks) await choose(click)
    expect(countAsked(request)).toBe(1)
    expectPageOfTom()
    expect(text()).toContain('Nothing was changed')
    expect(text()).not.toMatch(/You are still signed in|were not deleted|No new email/)
  })

  test('a mark is not saved for the other one, and nothing of the first one stays', async () => {
    await openPage()
    signInAsTom()
    answers[`PUT ${MARKS_PATH}`] = otherPerson()
    await choose('Mark as answered')
    expectPageOfTom()
    expect(text()).not.toContain('Undo')
  })

  test('every request names the person whose page is shown', async () => {
    await openPage()
    answers[`PUT ${MARKS_PATH}`] = { outcome: 'failed', reason: 'The disk is full' }
    await choose('Mark as answered')
    for (const click of ['Check for new email', 'Sign out', 'Delete my emails and sign out']) {
      await openMenu()
      await choose(click)
    }
    await choose('Delete and sign out')
    const { [SESSION_PATH]: _askedFirst, ...others } = shownPersons
    expect(Object.keys(others)).toHaveLength(7)
    expect(new Set(Object.values(others))).toEqual(new Set(['id-of-mia']))
  })
})

describe('a session that ended', () => {
  const noSession = () => new Response('Sign in first', { status: 401 })

  test.each([
    ['the list', LIST_PATH],
    ['the drafts', DRAFTS_PATH],
    ['the marks', MARKS_PATH],
  ])('shows the sign-in screen when %s cannot be read', async (_name, path) => {
    answers[path] = noSession()
    await openPage()
    expect(findSignIn()).not.toBeNull()
    expect(text()).toContain('You are signed out')
    expect(document.documentElement.outerHTML).not.toContain(VISIT)
  })

  test('shows the sign-in screen when a mark cannot be saved', async () => {
    await openPage()
    answers[`PUT ${MARKS_PATH}`] = noSession()
    await choose('Mark as answered')
    expect(findSignIn()).not.toBeNull()
    expect(document.documentElement.outerHTML).not.toContain(VISIT)
  })

  test.each([
    ['Check for new email', `POST ${FETCH_PATH}`, ['Check for new email'], 'You are signed out'],
    ['Sign out', `POST ${SIGN_OUT_PATH}`, ['Sign out'], 'You are signed out'],
    ['Delete', `DELETE ${ACCOUNT_PATH}`, ['Delete my emails', 'Delete and sign out'], 'This click deleted nothing'],
  ])('after “%s” shows the sign-in screen, which says only what is true', async (_name, request, clicks, words) => {
    await openPage()
    answers[request] = noSession()
    await openMenu()
    for (const click of clicks) await choose(click)
    expect(findSignIn()).not.toBeNull()
    expect(text()).toContain(words)
    expect(text()).not.toMatch(/still signed in|were not deleted|No new email|did not answer/)
  })

  test('is told also when the page notices it by itself', async () => {
    await openPage()
    answers[SESSION_PATH] = SIGN_IN_NEEDED
    await comeBackToTheWindow()
    expect(findSignIn()).not.toBeNull()
    expect(text()).toContain('You are signed out')
  })
})

describe('the invented emails', () => {
  test('need no sign-in and show nothing about one, also with a refusal in the address', async () => {
    history.replaceState(null, '', '/?sign-in=too-late')
    answers[SESSION_PATH] = { outcome: 'no-sign-in-needed' }
    await openPage()
    expect(text()).toContain(VISIT)
    expect(findSignIn()).toBeNull()
    expect(document.querySelector('[role="alert"]')).toBeNull()
    expect(document.querySelector('[aria-haspopup="menu"]')).toBeNull()
  })
})

test('a page without an answer about the sign-in can try again', async () => {
  delete answers[SESSION_PATH]
  await openPage()
  expect(text()).toContain('The list did not load')
  answers[SESSION_PATH] = signedIn()
  await choose('Try again')
  expect(text()).toContain(VISIT)
})

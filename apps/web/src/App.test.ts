import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { Window as BrowserWindow } from 'happy-dom'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { NO_SIGN_IN_NEEDED } from '@open-requests/core/accountMessages'
import { inventedPeople, makeCase, type Case } from '@open-requests/core/case'
import { DRAFTS_PATH, LIST_PATH, MARKS_PATH, SESSION_PATH } from '@open-requests/core/localServer'
import { decideMarkChange, NEVER_MARKED, type SavedMarks } from '@open-requests/core/markChange'
import { readMarkWish } from '@open-requests/core/markMessages'
import type { Mark } from '@open-requests/core/marks'
import type { PageDrafts } from '@open-requests/core/pageDrafts'
import { buildPageList, type PageList } from '@open-requests/core/pageList'
import type { ThreadResult } from '@open-requests/core/questions'
import App from './App.vue'
import { MARKS_KEY } from './composables/useSavedChoices.ts'

const { mia, anna, paul } = inventedPeople

const ask = (
  id: string,
  day: string,
  from: typeof anna,
  quote: string,
  body = `Hello Mia,\n${quote}`,
): ThreadResult => {
  const { thread }: Case = makeCase(id, 'direct', 'Solar A', [{ day, from, to: [mia], body }])
  return { thread, answer: { outcome: 'checked', found: [{ emailId: `${id}-1`, quote, status: 'open' }] } }
}

const askUnclearly = (id: string, project: string, day: string, quote: string): ThreadResult => {
  const { thread }: Case = makeCase(id, 'direct', project, [{ day, from: paul, to: [mia], body: quote }])
  return { thread, answer: { outcome: 'checked', found: [{ emailId: `${id}-1`, quote, status: 'unclear' }] } }
}

const PRICE = 'What does it cost?'
const VISIT = 'When is the visit?'
const FENCE = 'How high is the fence?'
const CRANE = 'When does the crane come?'
const HARMFUL = '<img src=x onerror=alert(1)>'

const listOf = (results: ThreadResult[]): PageList =>
  buildPageList(results, {
    finder: { kind: 'prepared' },
    mailboxName: 'invented emails',
    projects: [
      { name: 'Solar A', otherNames: [] },
      { name: 'Wind B', otherNames: [] },
    ],
    now: new Date('2026-11-20T09:00:00Z'),
  })

const resultsOfOneProject = [
  ask('price', '2026-11-02', anna, PRICE, `${HARMFUL}\n${PRICE}`),
  ask('visit', '2026-11-05', paul, VISIT),
  ask('fence', '2026-11-19', paul, FENCE),
]
const list = listOf(resultsOfOneProject)
const listOfTwoProjects = listOf([...resultsOfOneProject, askUnclearly('crane', 'Wind B', '2026-11-18', CRANE)])

const idOf = (quote: string): string => list.items.find((item) => item.quote === quote)?.id ?? ''

const drafts: PageDrafts = {
  outcome: 'read',
  unlistedCount: 0,
  drafts: [
    {
      requestId: idOf(PRICE),
      nextStep: 'reply',
      messages: [
        {
          name: anna.name,
          address: anna.address,
          copyTo: null,
          wish: null,
          isAnswer: true,
          text: `Hello Anna,\n${HARMFUL}`,
        },
      ],
      sources: [
        {
          title: 'Price list',
          day: '2026-11-01',
          passages: [{ before: 'Total: ', question: '100 euros', after: '.' }],
        },
      ],
      reason: 'The price list has it',
    },
    {
      requestId: idOf(VISIT),
      nextStep: 'ask',
      messages: [
        {
          name: 'Clara Voss',
          address: 'clara@crane.example',
          copyTo: null,
          wish: null,
          isAnswer: false,
          text: 'Hello Clara',
        },
        { name: paul.name, address: paul.address, copyTo: null, wish: null, isAnswer: true, text: 'Hello Paul' },
      ],
      sources: [],
      reason: 'Clara plans the visit',
    },
  ],
}

const LONGER_THAN_A_DOUBLE_CLICK_IN_MILLISECONDS = 1_000
const SCREENS = { computer: 1440, tablet: 1024, phone: 390 }

const { happyDOM: browser } = window as unknown as Pick<BrowserWindow, 'happyDOM'>

let page: VueWrapper

let answers: Record<string, unknown>
let marksOnServer: SavedMarks
let canServerSave: boolean

const changeMarkOnServer = (method: string, body: string): Response => {
  const wish = readMarkWish(method, body)
  if (!canServerSave || !wish) return new Response('', { status: 500 })
  const { questionId } = wish
  const change = { ...wish, changedAt: '2026-11-20T09:00:00.000Z' }
  const decision = decideMarkChange(marksOnServer[questionId] ?? NEVER_MARKED, change)
  marksOnServer = { ...marksOnServer, [questionId]: decision.saved }
  return new Response(JSON.stringify(decision))
}

const answerRequest = async (path: string, { method = 'GET', body }: RequestInit = {}): Promise<Response> => {
  if (method !== 'GET') return changeMarkOnServer(method, typeof body === 'string' ? body : '')
  const answer = path === MARKS_PATH ? { outcome: 'read', marks: marksOnServer } : answers[path]
  return answer === undefined ? new Response('', { status: 500 }) : new Response(JSON.stringify(answer))
}

const markOnServer = (quote: string, mark: Mark | null) => {
  const questionId = idOf(quote)
  const version = (marksOnServer[questionId]?.version ?? 0) + 1
  marksOnServer = { ...marksOnServer, [questionId]: { mark, version, changedAt: '2026-11-20T08:00:00.000Z' } }
}

const comeBackToTheWindow = async () => {
  window.dispatchEvent(new Event('blur'))
  await flushPromises()
  window.dispatchEvent(new Event('focus'))
  await flushPromises()
}

const showOn = (screen: keyof typeof SCREENS) => browser.setViewport({ width: SCREENS[screen], height: 900 })

const openPage = async (screen: keyof typeof SCREENS) => {
  showOn(screen)
  page = mount(App, { attachTo: document.body })
  await flushPromises()
}

const textOf = (selector: string): string => document.querySelector(selector)?.textContent?.trim() ?? ''
const openQuestion = (): string => textOf('#question-title')
const rows = (): string[] =>
  [...document.querySelectorAll('[role="option"]')].map((row) => row.getAttribute('aria-label') ?? '')

const findButton = (name: string): HTMLElement => {
  const buttons = [...document.querySelectorAll<HTMLElement>('button')]
  const button = buttons.find((one) => (one.getAttribute('aria-label') ?? one.textContent ?? '').trim() === name)
  if (!button) throw new Error(`No button “${name}”`)
  return button
}

const letTimePass = () => vi.setSystemTime(Date.now() + LONGER_THAN_A_DOUBLE_CLICK_IN_MILLISECONDS)

const click = async (name: string) => {
  letTimePass()
  findButton(name).click()
  await flushPromises()
}

const openRow = async (position: number) => {
  document.querySelectorAll<HTMLElement>('[role="option"]')[position]?.click()
  await flushPromises()
}

const findField = (): HTMLInputElement => {
  const field = document.querySelector<HTMLInputElement>('form input')
  if (!field) throw new Error('No field for the name')
  return field
}

const saveName = async (name: string) => {
  const field = findField()
  field.value = name
  field.dispatchEvent(new Event('input'))
  field.form?.dispatchEvent(new Event('submit', { cancelable: true }))
  await flushPromises()
}

const press = async (key: string, held: Pick<KeyboardEventInit, 'ctrlKey'> = {}) => {
  letTimePass()
  document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...held }))
  await flushPromises()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  localStorage.clear()
  history.replaceState(null, '')
  answers = { [SESSION_PATH]: NO_SIGN_IN_NEEDED, [LIST_PATH]: list, [DRAFTS_PATH]: drafts }
  marksOnServer = {}
  canServerSave = true
  vi.stubGlobal('fetch', answerRequest)
})

afterEach(() => {
  page.unmount()
  vi.useRealTimers()
  browser.settings.device.prefersReducedMotion = 'no-preference'
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('opening the page', () => {
  test('on a computer the longest wait is open with its prepared reply', async () => {
    await openPage('computer')
    expect(textOf('h1')).toBe('2 people are waiting')
    expect(rows()[0]).toBe('Anna Roth, Solar A, 18 days. What does it cost? Reply is ready.')
    expect(openQuestion()).toBe(PRICE)
    expect(document.body.textContent).toContain('The reply to Anna Roth is ready')
    expect(document.title).toBe('3 open | Open requests')
  })

  test.each([
    ['Asia/Ho_Chi_Minh', '21 November'],
    ['America/New_York', '20 November'],
  ])('days are those of the time zone of the browser, here %s', async (timeZone, day) => {
    const options = Intl.DateTimeFormat().resolvedOptions()
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ ...options, timeZone })
    answers[LIST_PATH] = { ...list, checkedAt: '2026-11-20T18:30:00.000Z' }
    await openPage('computer')
    expect(document.body.textContent).toContain(`3 conversations, as of ${day}`)
  })

  test.each(['tablet', 'phone'] as const)('on a %s the notes at the bottom are never cut off', async (screen) => {
    await openPage(screen)
    const notes = [...document.querySelectorAll('footer p')]
    expect(notes.map(({ textContent }) => textContent).join(' ')).toContain('Questions found by')
    expect(notes.filter(({ classList }) => classList.contains('truncate'))).toEqual([])
  })

  test('on a phone it shows the list, and a question covers it until the person goes back', async () => {
    await openPage('phone')
    expect(openQuestion()).toBe('')
    await openRow(1)
    expect(textOf('[role="dialog"] h2')).toBe(VISIT)
    await click('Back to the list')
    expect(openQuestion()).toBe('')
    expect(document.activeElement?.getAttribute('data-row-id')).toBe(idOf(VISIT))
  })

  test('on a phone the next question starts at the top, also when the person had scrolled down', async () => {
    await openPage('phone')
    await openRow(0)
    const dialog = document.querySelector('[role="dialog"]')
    if (!dialog) throw new Error('No open question')
    dialog.scrollTop = 400
    await click('Mark as answered')
    expect(openQuestion()).toBe(VISIT)
    expect(dialog.scrollTop).toBe(0)
  })

  test('a question opens by itself when the screen becomes wide enough', async () => {
    await openPage('phone')
    expect(openQuestion()).toBe('')
    showOn('computer')
    await flushPromises()
    expect(openQuestion()).toBe(PRICE)
  })

  test.each(['computer', 'tablet', 'phone'] as const)(
    'on a %s it always says where the list comes from',
    async (screen) => {
      await openPage(screen)
      expect(document.body.textContent).toContain('Invented emails')
      expect(document.body.textContent).toContain('The questions are a fixed list, the replies were written by AI.')
    },
  )

  test('says that it checks the emails only when that takes a moment', async () => {
    let sendList = () => {}
    const listIsReady = new Promise<void>((resolve) => {
      sendList = resolve
    })
    vi.stubGlobal('fetch', async (path: string, request?: RequestInit) => {
      if (path === LIST_PATH) await listIsReady
      return answerRequest(path, request)
    })
    await openPage('computer')
    expect(document.body.textContent).not.toContain('Checking the emails')
    await vi.waitFor(() => expect(document.body.textContent).toContain('Checking the emails'))
    sendList()
    await vi.waitFor(() => expect(openQuestion()).toBe(PRICE))
  })

  test('a list that does not load can be tried again', async () => {
    answers = {}
    await openPage('computer')
    expect(textOf('h1')).toBe('The list did not load')
    expect(document.body.textContent).not.toContain('vp run start')
    answers = { [SESSION_PATH]: NO_SIGN_IN_NEEDED, [LIST_PATH]: list, [DRAFTS_PATH]: drafts }
    await click('Try again')
    await vi.waitFor(() => expect(openQuestion()).toBe(PRICE))
    expect(document.activeElement?.id).toBe('list-title')
  })

  test('a list that does not load names the command for the person who runs the page', async () => {
    answers = { [SESSION_PATH]: NO_SIGN_IN_NEEDED }
    await openPage('computer')
    expect(textOf('h1')).toBe('The list did not load')
    expect(textOf('main .text-caption')).toContain('vp run start')
  })

  test('the focus stays on “Try again” when the list fails to load again', async () => {
    answers = {}
    await openPage('computer')
    expect(document.activeElement).toBe(findButton('Try again'))
    await click('Try again')
    await vi.waitFor(() => expect(document.activeElement).toBe(findButton('Try again')))
  })
})

describe('emails and drafts', () => {
  test('are only ever text, also when they contain HTML', async () => {
    await openPage('computer')
    expect(document.querySelector('img')).toBeNull()
    expect(textOf('article article')).toContain(HARMFUL)
    expect(textOf('ol')).toContain(HARMFUL)
  })

  test('the question is marked in the email', async () => {
    await openPage('computer')
    expect(textOf('article article mark')).toBe(PRICE)
  })

  test('a button brings the marked question into view and gives it the focus', async () => {
    await openPage('computer')
    const mark = document.querySelector<HTMLElement>('article article mark')
    if (!mark) throw new Error('No marked question')
    const scrollIntoView = vi.spyOn(mark, 'scrollIntoView')
    await click('Show the question in the email')
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' })
    expect(document.activeElement).toBe(mark)
  })

  test('the marked question comes into view without movement for people who asked for less of it', async () => {
    browser.settings.device.prefersReducedMotion = 'reduce'
    await openPage('computer')
    const mark = document.querySelector<HTMLElement>('article article mark')
    if (!mark) throw new Error('No marked question')
    const scrollIntoView = vi.spyOn(mark, 'scrollIntoView')
    await click('Show the question in the email')
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' })
  })

  test('a draft says why, for whom it is and that AI wrote it', async () => {
    await openPage('computer')
    expect(document.body.textContent).toContain('The price list has it.')
    expect(textOf('ol li')).toContain(anna.address)
    expect(document.body.textContent).toContain('Written by AI. Nothing is sent. Check it before you send it.')
  })

  test('a message says who gets a copy and which words asked for it, above its text', async () => {
    const copyTo = { name: 'Eva Lund', address: 'eva@client-a.example' }
    const wish = { words: `Please copy Eva ${HARMFUL}`, laterWords: [] }
    answers[DRAFTS_PATH] = {
      ...drafts,
      drafts: drafts.drafts.map((draft) => ({
        ...draft,
        messages: draft.messages.map((message) => ({ ...message, copyTo, wish })),
      })),
    }
    await openPage('computer')
    const message = textOf('ol li')
    const copyNote = `Copy to: Eva Lund (eva@client-a.example), who wrote: “Please copy Eva ${HARMFUL}”`
    expect(message).toContain(copyNote)
    expect(message.indexOf(copyNote)).toBeLessThan(message.indexOf('Hello Anna'))
    expect(document.querySelector('img')).toBeNull()
  })

  test('a question without a draft says that nothing is prepared', async () => {
    await openPage('computer')
    await openRow(2)
    expect(openQuestion()).toBe(FENCE)
    expect(document.body.textContent).toContain('No reply is prepared for this question')
  })

  test('an unclear question says why a person must look', async () => {
    answers[LIST_PATH] = listOfTwoProjects
    await openPage('computer')
    await openRow(2)
    expect(openQuestion()).toBe(CRANE)
    expect(textOf('article')).toContain('It is not clear if this was answered.')
  })

  test.each([
    ['no-preference', 'smooth'],
    ['reduce', 'auto'],
  ] as const)('opened sources move into view, with reduced motion %s', async (preference, behavior) => {
    browser.settings.device.prefersReducedMotion = preference
    await openPage('computer')
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
    await click('Show the sources (1)')
    expect(scroll.mock.calls).toEqual([[{ block: 'nearest', behavior }]])
    expect(scroll.mock.contexts[0]).toMatchObject({ textContent: expect.stringContaining('100 euros') })
  })

  test('sources stay closed until the person asks for them', async () => {
    await openPage('computer')
    expect(document.body.textContent).not.toContain('100 euros')
    await click('Show the sources (1)')
    expect(document.body.textContent).toContain('Total: 100 euros.')
    expect(findButton('Hide the sources (1)').getAttribute('aria-expanded')).toBe('true')
  })
})

describe('copying a message', () => {
  const copyWith = (write: (items: ClipboardItem[]) => Promise<void>) => {
    vi.spyOn(navigator.clipboard, 'write').mockImplementation(write)
  }

  test('copies exactly this message and says for whom it is', async () => {
    const copied: string[] = []
    copyWith(async ([item]) => {
      copied.push((await (await item?.getType('text/plain'))?.text()) ?? '')
    })
    await openPage('computer')
    await click('Copy: message to Anna Roth')
    expect(copied).toEqual([`Hello Anna,\n${HARMFUL}`])
    expect(findButton('Copied: message to Anna Roth').textContent).toContain('Copied')
  })

  test('copies the address of the receiver with its own button', async () => {
    const copied: string[] = []
    copyWith(async ([item]) => {
      copied.push((await (await item?.getType('text/plain'))?.text()) ?? '')
    })
    await openPage('computer')
    await click('Copy the address of Anna Roth')
    expect(copied).toEqual([anna.address])
    expect(findButton('Copied: the address of Anna Roth')).toBeDefined()
    expect(findButton('Copy: message to Anna Roth')).toBeDefined()
  })

  test('never claims success when the browser refuses', async () => {
    copyWith(() => Promise.reject(new Error('refused')))
    await openPage('computer')
    await click('Copy: message to Anna Roth')
    expect(findButton('Copy: message to Anna Roth')).toBeDefined()
    expect(textOf('ol [role="status"]')).toBe(
      'This browser did not allow copying. Select the text and copy it yourself.',
    )
    expect(document.querySelector('ol [role="status"]')?.classList).not.toContain('sr-only')
  })
})

describe('clearing a question', () => {
  test('opens the next one, and undo brings it back', async () => {
    await openPage('computer')
    await click('Mark as answered')
    expect(openQuestion()).toBe(VISIT)
    expect(document.activeElement?.id).toBe('question-title')
    await click('Undo')
    expect(openQuestion()).toBe(PRICE)
    expect(document.body.textContent).not.toContain('Marked as answered')
  })

  test('a double-click clears one question, not the next one too', async () => {
    await openPage('computer')
    await click('Mark as answered')
    findButton('Mark as waiting on Clara Voss').click()
    await flushPromises()
    expect(openQuestion()).toBe(VISIT)
    expect(rows()).toHaveLength(2)
  })

  test('undo goes back step by step, and a double-click on it goes one step', async () => {
    await openPage('computer')
    await click('Mark as answered')
    await click('Not a question')
    expect(document.body.textContent).toContain('2 changes can be undone')
    await click('Undo')
    findButton('Undo').click()
    await flushPromises()
    expect(openQuestion()).toBe(VISIT)
    expect(rows()).toHaveLength(2)
    await click('Undo')
    expect(openQuestion()).toBe(PRICE)
    expect(() => findButton('Undo')).toThrow()
  })

  test('waiting on the person who must be asked first takes one click', async () => {
    await openPage('computer')
    await click('Mark as answered')
    await click('Mark as waiting on Clara Voss')
    await click('Waiting on someone1')
    expect(rows()).toEqual(['Paul Lind, Solar A, 15 days. When is the visit? Waiting on Clara Voss since 20 November.'])
  })

  test('the person can name someone else', async () => {
    await openPage('computer')
    await click('Waiting on someone')
    await saveName('Tom Falk')
    expect(document.body.textContent).toContain('Waiting on Tom Falk')
    expect(openQuestion()).toBe(VISIT)
  })

  test('the form offers the people of the conversation', async () => {
    await openPage('computer')
    await click('Waiting on someone')
    const offered = [...(findField().list?.options ?? [])].map(({ value }) => value)
    expect(offered).toEqual(['Anna Roth', 'Mia Berg'])
  })

  test('the form starts with the present name', async () => {
    markOnServer(PRICE, { kind: 'waiting', on: 'Tom Falk' })
    await openPage('computer')
    await click('Waiting on someone1')
    await click('Change the name')
    expect(findField().value).toBe('Tom Falk')
  })

  test('a name of only spaces is not saved, and the form says what is missing', async () => {
    await openPage('computer')
    await click('Waiting on someone')
    await saveName('   ')
    expect(openQuestion()).toBe(PRICE)
    expect(textOf('form [role="alert"]')).toBe('Write the name of the person.')
    expect(document.activeElement).toBe(findField())
  })

  test('“Not a question” clears it, and “Put back” opens it again', async () => {
    await openPage('computer')
    await click('Not a question')
    expect(openQuestion()).toBe(VISIT)
    await click('Cleared1')
    expect(rows()).toEqual(['Anna Roth, Solar A, Cleared on 20 November. What does it cost? Not a question.'])
    await click('Put back')
    await click('Open3')
    expect(rows()).toHaveLength(3)
  })

  test('a question that waits can be put back', async () => {
    await openPage('computer')
    await click('Waiting on someone')
    await saveName('Tom Falk')
    await click('Waiting on someone1')
    await click('Put back')
    await click('Open3')
    expect(rows()).toHaveLength(3)
  })

  test('undo stays until the person closes it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    await openPage('computer')
    await click('Mark as answered')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(findButton('Undo')).toBeDefined()
    await click('Close this message')
    expect(() => findButton('Undo')).toThrow()
    expect(openQuestion()).toBe(VISIT)
  })

  test('is remembered the next time the page opens', async () => {
    await openPage('computer')
    await click('Mark as answered')
    page.unmount()
    await openPage('computer')
    expect(rows()).toHaveLength(2)
    expect(openQuestion()).toBe(VISIT)
  })
})

test.each(['computer', 'phone'] as const)(
  'on a %s a long question never makes the message about the last change wider than its place',
  async (screen) => {
    const longQuestion = `Can you ${'please tell us the date '.repeat(4)}?`
    answers[LIST_PATH] = listOf([ask('long', '2026-11-01', anna, longQuestion), ...resultsOfOneProject])
    await openPage(screen)
    if (screen === 'phone') await openRow(0)
    await click('Mark as answered')
    const placeOfMessage = findButton('Undo').closest('.grid')
    expect(placeOfMessage?.textContent).toContain(longQuestion.trim())
    expect([...(placeOfMessage?.classList ?? [])]).toContain('grid-cols-[minmax(0,1fr)]')
  },
)

describe('marks that everybody sees', () => {
  const CONFLICT = 'Somebody else marked this as answered before you'
  const NOT_SAVED = 'Your choices are not saved'
  const NOT_READ = 'The saved choices could not be read'
  const shownText = () => document.body.textContent
  const readServer = (quote: string) => marksOnServer[idOf(quote)]?.mark

  test('a mark made in one window shows in a second one', async () => {
    await openPage('computer')
    await click('Mark as answered')
    page.unmount()
    localStorage.clear()
    await openPage('computer')
    expect(rows()).toHaveLength(2)
    expect(readServer(PRICE)).toEqual({ kind: 'answered' })
  })

  test('a mark of somebody else shows when the person comes back to this window', async () => {
    await openPage('computer')
    markOnServer(PRICE, { kind: 'answered' })
    await comeBackToTheWindow()
    expect(rows()).toHaveLength(2)
    expect(openQuestion()).toBe(PRICE)
    expect(textOf('article header [role="status"]')).toBe('Somebody else marked this as answered')
    await openRow(0)
    expect(openQuestion()).toBe(VISIT)
    expect(textOf('article header [role="status"]')).toBe('')
  })

  test('a press on “Mark as answered” never puts back what somebody else answered in the meantime', async () => {
    await openPage('computer')
    const pressed = findButton('Mark as answered')
    pressed.focus()
    markOnServer(PRICE, { kind: 'answered' })
    await comeBackToTheWindow()
    if (pressed.isConnected) pressed.click()
    await flushPromises()
    expect(readServer(PRICE)).toEqual({ kind: 'answered' })
    expect(openQuestion()).toBe(PRICE)
    expect(document.activeElement?.id).toBe('question-title')
    await click('Put back')
    expect(readServer(PRICE)).toBeNull()
  })

  test.each(['computer', 'phone'] as const)(
    'on a %s a half-written name stays when somebody else marks the question',
    async (screen) => {
      await openPage(screen)
      if (screen === 'phone') await openRow(0)
      await click('Waiting on someone')
      const field = findField()
      field.value = 'Tom F'
      field.dispatchEvent(new Event('input'))
      for (const mark of [{ kind: 'answered' }, { kind: 'waiting', on: 'Eva Lund' }] as const) {
        markOnServer(PRICE, mark)
        await comeBackToTheWindow()
        expect(openQuestion()).toBe(PRICE)
        expect(findField().value).toBe('Tom F')
      }
      expect(shownText()).toContain('Somebody else marked this as waiting on Eva Lund')
      await saveName('Tom Falk')
      expect(readServer(PRICE)).toEqual({ kind: 'waiting', on: 'Tom Falk' })
    },
  )

  test('undo is saved for everybody too', async () => {
    await openPage('computer')
    await click('Mark as answered')
    await click('Undo')
    expect(readServer(PRICE)).toBeNull()
    expect(openQuestion()).toBe(PRICE)
  })

  test('undo before the first save is finished also ends with an open question', async () => {
    await openPage('computer')
    findButton('Mark as answered').click()
    await nextTick()
    findButton('Undo').click()
    await flushPromises()
    expect(readServer(PRICE)).toBeNull()
    expect(rows()).toHaveLength(3)
  })

  test('changing the same question again while it is being saved is not mistaken for somebody else', async () => {
    const answersMayArrive = Promise.withResolvers<void>()
    vi.stubGlobal('fetch', async (path: string, options?: RequestInit) => {
      const answer = await answerRequest(path, options)
      if (options?.method !== 'GET') await answersMayArrive.promise
      return answer
    })
    await openPage('computer')
    await click('Mark as answered')
    expect(readServer(PRICE)).toEqual({ kind: 'answered' })
    await click('Undo')
    await click('Not a question')
    answersMayArrive.resolve()
    await flushPromises()
    expect(shownText()).not.toContain('Somebody else')
    expect(readServer(PRICE)).toEqual({ kind: 'not-a-question' })
    await click('Cleared1')
    expect(rows()).toEqual(['Anna Roth, Solar A, Cleared on 20 November. What does it cost? Not a question.'])
  })

  test('the second person is told what the first one did, and can keep it', async () => {
    await openPage('computer')
    markOnServer(PRICE, { kind: 'answered' })
    await click('Not a question')
    expect(shownText()).toContain(CONFLICT)
    expect(shownText()).toContain('Your choice: Not a question')
    expect(() => findButton('Undo')).toThrow()
    await click('Keep theirs')
    expect(shownText()).not.toContain(CONFLICT)
    expect(readServer(PRICE)).toEqual({ kind: 'answered' })
    await click('Cleared1')
    expect(rows()).toEqual(['Anna Roth, Solar A, Cleared on 20 November. What does it cost? Answered.'])
  })

  test('the second person can use the own choice instead, and can undo that', async () => {
    await openPage('computer')
    markOnServer(PRICE, { kind: 'answered' })
    await click('Not a question')
    await click('Use mine')
    expect(shownText()).not.toContain(CONFLICT)
    expect(readServer(PRICE)).toEqual({ kind: 'not-a-question' })
    await click('Undo')
    expect(readServer(PRICE)).toEqual({ kind: 'answered' })
  })

  test('on a phone the choice between both is shown above the next question', async () => {
    await openPage('phone')
    markOnServer(PRICE, { kind: 'answered' })
    await openRow(0)
    await click('Not a question')
    expect(textOf('[role="dialog"]')).toContain(CONFLICT)
    await click('Use mine')
    expect(readServer(PRICE)).toEqual({ kind: 'not-a-question' })
  })

  test('a mark that cannot be saved stays on the screen, and is saved with the next one', async () => {
    await openPage('computer')
    canServerSave = false
    await click('Mark as answered')
    expect(shownText()).toContain(NOT_SAVED)
    expect(openQuestion()).toBe(VISIT)
    canServerSave = true
    await click('Mark as waiting on Clara Voss')
    expect(shownText()).not.toContain(NOT_SAVED)
    expect([readServer(PRICE), readServer(VISIT)]).toEqual([
      { kind: 'answered' },
      { kind: 'waiting', on: 'Clara Voss' },
    ])
  })

  test.each(['computer', 'phone'] as const)(
    'on a %s a choice that cannot be saved is a warning, and one click sends it again',
    async (screen) => {
      await openPage(screen)
      if (screen === 'phone') await openRow(0)
      canServerSave = false
      await click('Mark as answered')
      const place = screen === 'phone' ? '[role="dialog"] ' : ''
      expect(textOf(`${place}[role="alert"]`)).toContain(NOT_SAVED)
      expect(shownText()).toContain('“Marked as answered” is not saved yet')
      await click('Try again')
      expect(textOf(`${place}[role="alert"]`)).toContain(NOT_SAVED)
      canServerSave = true
      await click('Try again')
      expect(shownText()).not.toContain('not saved')
      expect(shownText()).toContain('Marked as answered')
      expect(readServer(PRICE)).toEqual({ kind: 'answered' })
    },
  )

  test('a choice that was saved although its answer was lost can be undone and changed without a question', async () => {
    const loseAnswers = () =>
      vi.stubGlobal('fetch', async (path: string, options?: RequestInit) => {
        const answer = await answerRequest(path, options)
        if (options?.method === 'PUT') throw new TypeError('The connection was lost')
        return answer
      })
    loseAnswers()
    await openPage('computer')
    await click('Mark as answered')
    expect(readServer(PRICE)).toEqual({ kind: 'answered' })
    vi.stubGlobal('fetch', answerRequest)
    await click('Undo')
    await comeBackToTheWindow()
    expect(readServer(PRICE)).toBeNull()
    expect(openQuestion()).toBe(PRICE)
    loseAnswers()
    await click('Mark as answered')
    vi.stubGlobal('fetch', answerRequest)
    await click('Undo')
    await click('Not a question')
    expect(readServer(PRICE)).toEqual({ kind: 'not-a-question' })
    expect(shownText()).not.toContain('Somebody else')
  })

  test('an undo that the server did not confirm is called unsaved until the server has it', async () => {
    vi.stubGlobal('fetch', async (path: string, options?: RequestInit) => {
      if (options?.method === 'GET') return answerRequest(path, options)
      if (options?.method === 'PUT') await answerRequest(path, options)
      throw new TypeError('The connection was lost')
    })
    await openPage('computer')
    await click('Mark as answered')
    await click('Undo')
    expect(openQuestion()).toBe(PRICE)
    expect(readServer(PRICE)).toEqual({ kind: 'answered' })
    expect(shownText()).toContain(NOT_SAVED)
    vi.stubGlobal('fetch', answerRequest)
    await comeBackToTheWindow()
    expect(readServer(PRICE)).toBeNull()
    expect(shownText()).not.toContain(NOT_SAVED)
  })

  test('the page says so when the server does not list the question any more', async () => {
    await openPage('computer')
    vi.stubGlobal('fetch', async () => new Response('This question is not in the list', { status: 404 }))
    await click('Mark as answered')
    expect(shownText()).toContain('This question is not in the list of the server any more')
    expect(shownText()).not.toContain('The server did not answer')
  })

  test('the page says when the saved marks could not be read, and shows them as soon as it can', async () => {
    markOnServer(PRICE, { kind: 'answered' })
    vi.stubGlobal('fetch', async (path: string, options?: RequestInit) =>
      path === MARKS_PATH ? new Response('', { status: 500 }) : answerRequest(path, options),
    )
    await openPage('computer')
    expect(textOf('[role="alert"]')).toContain(NOT_READ)
    expect(rows()).toHaveLength(3)
    vi.stubGlobal('fetch', answerRequest)
    await click('Try again')
    expect(shownText()).not.toContain(NOT_READ)
    expect(rows()).toHaveLength(2)
  })
})

describe('marks that an older page kept in this browser', () => {
  const keepInBrowser = (quote: string, mark: Mark) =>
    localStorage.setItem(MARKS_KEY, JSON.stringify({ [idOf(quote)]: mark }))

  test('move to the server once and then leave the browser', async () => {
    keepInBrowser(PRICE, { kind: 'answered' })
    await openPage('computer')
    expect(rows()).toHaveLength(2)
    expect(marksOnServer[idOf(PRICE)]).toMatchObject({ mark: { kind: 'answered' }, version: 1 })
    expect(localStorage.getItem(MARKS_KEY)).toBeNull()
    page.unmount()
    await openPage('computer')
    expect(marksOnServer[idOf(PRICE)]).toMatchObject({ version: 1 })
  })

  test('stay in the browser when the server does not save them, and move the next time', async () => {
    canServerSave = false
    keepInBrowser(PRICE, { kind: 'answered' })
    await openPage('computer')
    expect(rows()).toHaveLength(2)
    expect(localStorage.getItem(MARKS_KEY)).toContain(idOf(PRICE))
    page.unmount()
    canServerSave = true
    await openPage('computer')
    expect(marksOnServer[idOf(PRICE)]?.mark).toEqual({ kind: 'answered' })
    expect(localStorage.getItem(MARKS_KEY)).toBeNull()
  })

  test('never replace the mark of somebody else without asking', async () => {
    keepInBrowser(PRICE, { kind: 'not-a-question' })
    markOnServer(PRICE, { kind: 'answered' })
    await openPage('computer')
    expect(localStorage.getItem(MARKS_KEY)).not.toBeNull()
    await click('Keep theirs')
    expect(marksOnServer[idOf(PRICE)]?.mark).toEqual({ kind: 'answered' })
    expect(localStorage.getItem(MARKS_KEY)).toBeNull()
  })
})

describe('when the browser does not allow saving', () => {
  const NOTE = 'The chosen project is not saved'

  test('the page says so as soon as it opens, and marks still work', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked')
    })
    await openPage('computer')
    expect(document.body.textContent).toContain(NOTE)
    await click('Mark as answered')
    expect(openQuestion()).toBe(VISIT)
    expect(marksOnServer[idOf(PRICE)]?.mark).toEqual({ kind: 'answered' })
  })

  test('the note disappears as soon as saving works', async () => {
    answers[LIST_PATH] = listOfTwoProjects
    const save = vi.spyOn(localStorage, 'setItem')
    await openPage('computer')
    expect(document.body.textContent).not.toContain(NOTE)
    save.mockImplementation(() => {
      throw new Error('full')
    })
    await click('Wind B1')
    expect(document.body.textContent).toContain(NOTE)
    save.mockRestore()
    await click('Solar A3')
    expect(document.body.textContent).not.toContain(NOTE)
  })
})

describe('choosing a project', () => {
  beforeEach(() => {
    answers[LIST_PATH] = listOfTwoProjects
  })

  test('in the rail shows its questions, also the next time the page opens', async () => {
    await openPage('computer')
    await click('Wind B1')
    expect(textOf('h1')).toBe('1 person is waiting in Wind B')
    expect(openQuestion()).toBe(CRANE)
    page.unmount()
    await openPage('computer')
    expect(textOf('h1')).toBe('1 person is waiting in Wind B')
  })

  test('on a smaller screen works with the list of projects', async () => {
    await openPage('tablet')
    const select = document.querySelector('select')
    if (!select) throw new Error('No list of projects')
    select.selectedIndex = [...select.options].findIndex(({ text }) => text.includes('Wind B'))
    select.dispatchEvent(new Event('change'))
    await flushPromises()
    expect(textOf('h1')).toBe('1 person is waiting in Wind B')
  })
})

describe('finding a question', () => {
  test('the down key opens the next question', async () => {
    await openPage('computer')
    document.querySelector<HTMLElement>('[role="option"]')?.focus()
    await press('ArrowDown')
    expect(openQuestion()).toBe(VISIT)
  })

  test('the filter shows one next step', async () => {
    await openPage('computer')
    await click('Ask first1')
    expect(rows()).toEqual(['Paul Lind, Solar A, 15 days. When is the visit? Ask Clara Voss first.'])
  })

  test('an empty view leads back to the open questions', async () => {
    await openPage('computer')
    await click('Cleared0')
    expect(textOf('h1')).toBe('No question is cleared')
    await click('Show open questions')
    expect(openQuestion()).toBe(PRICE)
  })
})

const findSearch = (): HTMLInputElement => {
  const field = document.querySelector<HTMLInputElement>('input[type="search"]')
  if (!field) throw new Error('No field for the search')
  return field
}

const searchFor = async (words: string) => {
  const field = findSearch()
  field.focus()
  field.value = words
  field.dispatchEvent(new Event('input'))
  await flushPromises()
}

describe('searching', () => {
  test('shows the matching questions while the person writes, and the focus stays in the field', async () => {
    await openPage('computer')
    await searchFor('fence')
    expect(rows()).toHaveLength(1)
    expect(openQuestion()).toBe(FENCE)
    expect(document.body.textContent).toContain('1 question matches')
    expect(document.activeElement).toBe(findSearch())
  })

  test('without a match offers to clear the search, and then the field is empty and ready', async () => {
    await openPage('phone')
    await searchFor('crane')
    expect(document.body.textContent).toContain('No question matches “crane”.')
    await click('Clear the search')
    expect(rows()).toHaveLength(3)
    expect(findSearch().value).toBe('')
    expect(document.activeElement).toBe(findSearch())
  })
})

describe('a conversation with more than one question', () => {
  const { thread } = makeCase('both', 'direct', 'Solar A', [
    { day: '2026-11-18', from: anna, to: [mia], body: `${VISIT}\n${FENCE}` },
  ])
  const found = [VISIT, FENCE].map((quote) => ({ emailId: 'both-1', quote, status: 'open' as const }))

  test.each(['computer', 'phone'] as const)('on a %s one click opens the other question', async (screen) => {
    answers[LIST_PATH] = listOf([{ thread, answer: { outcome: 'checked', found } }])
    await openPage(screen)
    await openRow(0)
    expect(document.body.textContent).toContain('This conversation has 1 more open question')
    findButton(FENCE).focus()
    await click(FENCE)
    expect(openQuestion()).toBe(FENCE)
    expect(textOf('article article mark')).toBe(FENCE)
    expect(document.activeElement?.id).toBe('question-title')
  })
})

describe('a conversation that could not be checked', () => {
  test('is cleared with one click after reading, and undo brings it back', async () => {
    const { thread } = makeCase('lease', 'direct', 'Lease', [{ day: '2026-11-10', from: paul, to: [mia], body: VISIT }])
    const failed: ThreadResult = { thread, answer: { outcome: 'failed', reason: 'refusal' } }
    answers[LIST_PATH] = listOf([...resultsOfOneProject, failed])
    await openPage('computer')
    await click('Could not be checked1')
    await click('I have read it')
    expect(document.body.textContent).toContain('You have read everything that could not be checked.')
    expect(Object.values(marksOnServer)).toMatchObject([{ mark: { kind: 'no-reply-needed' } }])
    await click('Undo')
    expect(openQuestion()).toBe('Lease')
  })
})

describe('shortcuts', () => {
  const pressWithCtrl = (key: string) => press(key, { ctrlKey: true })

  test('Ctrl+Enter presses the main button, and Ctrl+Z takes it back', async () => {
    await openPage('computer')
    expect(findButton('Mark as answered').getAttribute('aria-keyshortcuts')).toBe('Control+Enter')
    await pressWithCtrl('Enter')
    expect(openQuestion()).toBe(VISIT)
    expect(rows()).toHaveLength(2)
    expect(findButton('Undo').getAttribute('aria-keyshortcuts')).toBe('Control+Z')
    await pressWithCtrl('z')
    expect(openQuestion()).toBe(PRICE)
    expect(rows()).toHaveLength(3)
  })

  test('Ctrl+Z in the search field changes only the text', async () => {
    await openPage('computer')
    await pressWithCtrl('Enter')
    findSearch().focus()
    await pressWithCtrl('z')
    expect(rows()).toHaveLength(2)
  })

  test('Ctrl+Enter does not clear the question while the person writes a name', async () => {
    await openPage('computer')
    await click('Waiting on someone')
    findField().focus()
    await pressWithCtrl('Enter')
    expect(rows()).toHaveLength(3)
  })
})

describe('the back button of a phone', () => {
  const pressBack = async () => {
    history.back()
    await vi.waitFor(() => expect(openQuestion()).toBe(''))
  }

  test('closes the question and stays on the page', async () => {
    await openPage('phone')
    const stepsBefore = history.length
    await openRow(1)
    expect(history.length).toBe(stepsBefore + 1)
    expect(location.href).not.toContain(idOf(VISIT))
    await pressBack()
    expect(rows()).toHaveLength(3)
    expect(document.activeElement?.getAttribute('data-row-id')).toBe(idOf(VISIT))
  })

  test('never leaves the page after a reload with an open question', async () => {
    history.replaceState({ isQuestionOpen: true }, '')
    await openPage('phone')
    const stepsBefore = history.length
    await openRow(1)
    expect(history.length).toBe(stepsBefore + 1)
    await click('Back to the list')
    await vi.waitFor(() => expect(history.state?.isQuestionOpen).not.toBe(true))
    expect(rows()).toHaveLength(3)
  })

  test('has one step for all questions that are answered one after the other', async () => {
    await openPage('phone')
    await openRow(0)
    const stepsWithQuestion = history.length
    await click('Mark as answered')
    expect(openQuestion()).toBe(VISIT)
    expect(history.length).toBe(stepsWithQuestion)
  })

  test('is not needed on a computer, where the list stays visible', async () => {
    await openPage('computer')
    const stepsBefore = history.length
    await openRow(1)
    expect(history.length).toBe(stepsBefore)
  })
})

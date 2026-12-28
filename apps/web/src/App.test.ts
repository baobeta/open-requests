import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { Window as BrowserWindow } from 'happy-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { inventedPeople, makeCase, type Case } from '@open-requests/core/case'
import { DRAFTS_PATH, LIST_PATH } from '@open-requests/core/localServer'
import type { PageDrafts } from '@open-requests/core/pageDrafts'
import { buildPageList, type PageList } from '@open-requests/core/pageList'
import type { ThreadResult } from '@open-requests/core/questions'
import App from './App.vue'
import { MARKS_KEY } from './composables/useSavedChoices.ts'

const { mia, anna, paul } = inventedPeople

const ask = (id: string, day: string, from: typeof anna, quote: string, body = `Hello Mia,\n${quote}`): ThreadResult => {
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
      messages: [{ name: anna.name, address: anna.address, copyTo: null, wish: null, isAnswer: true, text: `Hello Anna,\n${HARMFUL}` }],
      sources: [{ title: 'Price list', day: '2026-11-01', passages: [{ before: 'Total: ', question: '100 euros', after: '.' }] }],
      reason: 'The price list has it',
    },
    {
      requestId: idOf(VISIT),
      nextStep: 'ask',
      messages: [
        { name: 'Clara Voss', address: 'clara@crane.example', copyTo: null, wish: null, isAnswer: false, text: 'Hello Clara' },
        { name: paul.name, address: paul.address, copyTo: null, wish: null, isAnswer: true, text: 'Hello Paul' },
      ],
      sources: [],
      reason: 'Clara plans the visit',
    },
  ],
}

const SCREENS = { computer: 1440, tablet: 1024, phone: 390 }

const { happyDOM: browser } = window as unknown as Pick<BrowserWindow, 'happyDOM'>

let page: VueWrapper

let answers: Record<string, unknown>

const answerRequest = async (path: string): Promise<Response> =>
  answers[path] === undefined ? new Response('', { status: 500 }) : new Response(JSON.stringify(answers[path]))

const showOn = (screen: keyof typeof SCREENS) => browser.setViewport({ width: SCREENS[screen], height: 900 })

const openPage = async (screen: keyof typeof SCREENS) => {
  showOn(screen)
  page = mount(App, { attachTo: document.body })
  await flushPromises()
}

const textOf = (selector: string): string => document.querySelector(selector)?.textContent?.trim() ?? ''
const openQuestion = (): string => textOf('article mark')
const summary = (): string => textOf('header p')
const rows = (): string[] => [...document.querySelectorAll('[data-row-id]')].map((row) => row.getAttribute('aria-label') ?? '')

const findButton = (name: string): HTMLElement => {
  const buttons = [...document.querySelectorAll<HTMLElement>('button')]
  const button = buttons.find((one) => (one.getAttribute('aria-label') ?? one.textContent ?? '').trim() === name)
  if (!button) throw new Error(`No button “${name}”`)
  return button
}

const click = async (name: string) => {
  findButton(name).click()
  await flushPromises()
}

const openRow = async (position: number) => {
  document.querySelectorAll<HTMLElement>('[data-row-id]')[position]?.click()
  await flushPromises()
}

beforeEach(() => {
  localStorage.clear()
  answers = { [LIST_PATH]: list, [DRAFTS_PATH]: drafts }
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
    expect(textOf('h1')).toBe('Open requests')
    expect(summary()).toBe('3 questions are waiting')
    expect(rows()[0]).toBe('18 days. What does it cost? Anna Roth, Solar A. Reply ready.')
    expect(textOf('#question-title')).toBe('Anna Roth')
    expect(textOf('article')).toContain('Waiting longest: 18 days')
    expect(openQuestion()).toBe(PRICE)
    expect(findButton('Copy message to Anna Roth')).toBeDefined()
    expect(document.title).toBe('3 open | Open requests')
  })

  test('nothing but the open list is offered until a question is marked', async () => {
    await openPage('computer')
    expect(document.querySelector('nav')).toBeNull()
    await click('Mark as replied')
    expect(textOf('nav')).toContain('Cleared (1)')
  })

  test('on a phone it shows the list, and a question covers it until the person goes back', async () => {
    await openPage('phone')
    expect(openQuestion()).toBe('')
    await openRow(1)
    expect(textOf('[role="dialog"] h2')).toBe('Paul Lind')
    expect(textOf('[role="dialog"] mark')).toBe(VISIT)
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
    await click('Mark as replied')
    expect(openQuestion()).toBe(VISIT)
    expect(dialog.scrollTop).toBe(0)
    expect(textOf('[role="dialog"] [role="status"]')).toBe('Marked as replied: Anna Roth, Solar A')
  })

  test('a question opens by itself when the screen becomes wide enough', async () => {
    await openPage('phone')
    expect(openQuestion()).toBe('')
    showOn('computer')
    await flushPromises()
    expect(openQuestion()).toBe(PRICE)
  })

  test.each(['computer', 'tablet', 'phone'] as const)('on a %s it always says where the list comes from', async (screen) => {
    await openPage(screen)
    expect(textOf('footer')).toContain('This app never sends email.')
    expect(textOf('footer')).toContain('Invented emails')
    expect(textOf('footer')).toContain('Known answers for trying this page, not an AI result.')
  })

  test('a list that does not load can be tried again', async () => {
    answers = {}
    await openPage('computer')
    expect(textOf('h1')).toBe('The list did not load')
    answers = { [LIST_PATH]: list, [DRAFTS_PATH]: drafts }
    await click('Try again')
    await vi.waitFor(() => expect(openQuestion()).toBe(PRICE))
    expect(document.activeElement?.id).toBe('list-title')
  })

  test('the focus stays on “Try again” when the list fails to load again', async () => {
    answers = {}
    await openPage('computer')
    expect(document.activeElement).toBe(findButton('Try again'))
    await click('Try again')
    await vi.waitFor(() => expect(document.activeElement).toBe(findButton('Try again')))
  })
})

describe('emails and prepared messages', () => {
  test('are only ever text, also when they contain HTML', async () => {
    await openPage('computer')
    expect(document.querySelector('img')).toBeNull()
    expect(textOf('article > p')).toContain(HARMFUL)
    expect(textOf('article section')).toContain(HARMFUL)
  })

  test('only the email with the question is shown until the person asks for the conversation', async () => {
    await openPage('computer')
    expect(document.querySelector('article article')).toBeNull()
    await click('Show the whole conversation (1 email)')
    expect(textOf('article article')).toContain(anna.address)
  })

  test('a reply says for whom it is and that AI wrote it', async () => {
    await openPage('computer')
    expect(textOf('article section h3')).toBe('Written by AI. Check it before you copy.')
    expect(textOf('article section')).toContain(anna.address)
    expect(textOf('article')).toContain('Copy it, send it from your mail, then mark it here.')
  })

  test('asking first shows whom to ask, then what to tell the person who waits', async () => {
    await openPage('computer')
    await openRow(1)
    const cards = [...document.querySelectorAll('article section')].map((card) => card.textContent ?? '')
    expect(textOf('article')).toContain('Clara plans the visit.')
    expect(cards).toHaveLength(2)
    expect(cards[0]).toContain('First, ask Clara Voss')
    expect(cards[1]).toContain('Then, tell Paul Lind')
    expect(textOf('article')).toContain('Copy both, send them from your mail, then mark it here.')
  })

  test('a question without a draft says that nothing is prepared, and for whom the reply is', async () => {
    await openPage('computer')
    await openRow(2)
    expect(openQuestion()).toBe(FENCE)
    expect(textOf('article section h3')).toBe('Nothing prepared. Write this reply yourself.')
    expect(textOf('article section')).toContain(paul.address)
    expect(textOf('article section button')).toBe('')
  })

  test('an unclear question says why a person must look', async () => {
    answers[LIST_PATH] = listOfTwoProjects
    await openPage('computer')
    await openRow(2)
    expect(openQuestion()).toBe(CRANE)
    expect(textOf('article')).toContain('It is not clear if this was answered.')
  })

  test('the facts name their sources, and the passages open when the person asks', async () => {
    await openPage('computer')
    expect(document.body.textContent).not.toContain('100 euros')
    await click('Facts taken from: Price list, 1 November')
    expect(document.body.textContent).toContain('Total: 100 euros.')
    expect(findButton('Facts taken from: Price list, 1 November').getAttribute('aria-expanded')).toBe('true')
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
    await click('Copy message to Anna Roth')
    expect(copied).toEqual([`Hello Anna,\n${HARMFUL}`])
    expect(findButton('Copied: message to Anna Roth').textContent).toContain('Copied')
  })

  test('never claims success when the browser refuses', async () => {
    copyWith(() => Promise.reject(new Error('refused')))
    await openPage('computer')
    await click('Copy message to Anna Roth')
    expect(findButton('Copy message to Anna Roth')).toBeDefined()
    expect(textOf('section [role="status"]')).toBe('This browser did not allow copying. Select the text and copy it yourself.')
    expect(document.querySelector('section [role="status"]')?.classList).not.toContain('sr-only')
  })
})

describe('marking a question', () => {
  test('leaves one line in its place, opens the next one, and undo brings it back', async () => {
    await openPage('computer')
    await click('Mark as replied')
    expect(summary()).toBe('2 questions are waiting')
    expect(textOf('section ul li')).toBe('Marked as replied: Anna Roth, Solar AUndo')
    expect(openQuestion()).toBe(VISIT)
    expect(document.activeElement?.id).toBe('question-title')
    await click('Undo')
    expect(openQuestion()).toBe(PRICE)
    expect(document.body.textContent).not.toContain('Marked as replied')
  })

  test('as asked takes one click and moves it to the people we wait for', async () => {
    await openPage('computer')
    await openRow(1)
    await click('Mark as asked')
    await click('Waiting on someone (1)')
    expect(rows()).toEqual(['15 days. When is the visit? Paul Lind, Solar A. Waiting on Clara Voss.'])
  })

  test('“No reply needed” clears it', async () => {
    await openPage('computer')
    await click('No reply needed')
    await click('Cleared (1)')
    expect(rows()).toEqual(['18 days. What does it cost? Anna Roth, Solar A. No reply needed.'])
  })

  test('“Not a question” clears it, and “Put back” opens it again', async () => {
    await openPage('computer')
    await click('Not a question')
    expect(openQuestion()).toBe(VISIT)
    await click('Cleared (1)')
    expect(rows()).toEqual(['18 days. What does it cost? Anna Roth, Solar A. Not a question.'])
    await click('Put back')
    await click('Open (3)')
    expect(rows()).toHaveLength(3)
  })

  test('a question that waits can be put back', async () => {
    await openPage('computer')
    await openRow(1)
    await click('Mark as asked')
    await click('Waiting on someone (1)')
    await click('Put back')
    await click('Open (3)')
    expect(rows()).toHaveLength(3)
  })

  test('undo stays until the next change', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await openPage('computer')
    await click('Mark as replied')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(findButton('Undo')).toBeDefined()
    expect(openQuestion()).toBe(VISIT)
  })

  test('in another tab changes this page too', async () => {
    await openPage('computer')
    const newValue = JSON.stringify({ [idOf(PRICE)]: { kind: 'answered' } })
    localStorage.setItem(MARKS_KEY, newValue)
    window.dispatchEvent(new StorageEvent('storage', { key: MARKS_KEY, newValue, storageArea: localStorage }))
    await flushPromises()
    expect(rows()).toHaveLength(2)
    expect(openQuestion()).toBe(VISIT)
  })

  test('is remembered the next time the page opens', async () => {
    await openPage('computer')
    await click('Mark as replied')
    page.unmount()
    await openPage('computer')
    expect(rows()).toHaveLength(2)
    expect(openQuestion()).toBe(VISIT)
  })

  test('says so when the browser cannot save it', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked')
    })
    await openPage('computer')
    await click('Mark as replied')
    expect(document.body.textContent).toContain('Your choices are not saved')
    expect(openQuestion()).toBe(VISIT)
  })
})

describe('when the browser does not allow saving', () => {
  const NOTE = 'Your choices are not saved'

  test('the page says so as soon as it opens', async () => {
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    await openPage('computer')
    expect(document.body.textContent).toContain(NOTE)
  })

  test('the note disappears as soon as saving works', async () => {
    const save = vi.spyOn(localStorage, 'setItem')
    await openPage('computer')
    expect(document.body.textContent).not.toContain(NOTE)
    save.mockImplementation(() => {
      throw new Error('full')
    })
    await click('Mark as replied')
    expect(document.body.textContent).toContain(NOTE)
    save.mockRestore()
    await click('Mark as asked')
    expect(document.body.textContent).not.toContain(NOTE)
  })
})

describe('choosing a project', () => {
  beforeEach(() => {
    answers[LIST_PATH] = listOfTwoProjects
  })

  const chooseProject = async (name: string) => {
    const select = document.querySelector('select')
    if (!select) throw new Error('No list of projects')
    select.selectedIndex = [...select.options].findIndex(({ text }) => text.includes(name))
    select.dispatchEvent(new Event('change'))
    await flushPromises()
  }

  test.each(['computer', 'tablet'] as const)('on a %s shows its questions, also the next time the page opens', async (screen) => {
    await openPage(screen)
    await chooseProject('Wind B')
    expect(summary()).toBe('1 question is waiting in Wind B')
    expect(openQuestion()).toBe(CRANE)
    page.unmount()
    await openPage(screen)
    expect(summary()).toBe('1 question is waiting in Wind B')
  })
})

describe('finding a question', () => {
  test('the filter shows one kind of preparation', async () => {
    await openPage('computer')
    await click('Ask first (1)')
    expect(rows()).toEqual(['15 days. When is the visit? Paul Lind, Solar A. Ask first.'])
  })

  test('“Nothing prepared” also shows the questions that have no draft', async () => {
    await openPage('computer')
    await click('Nothing prepared (1)')
    expect(rows()).toHaveLength(1)
    expect(openQuestion()).toBe(FENCE)
  })

  test('an empty filter leads back to all open questions', async () => {
    await openPage('computer')
    await click('Mark as replied')
    await click('Not a question')
    await click('Reply ready (0)')
    expect(rows()).toEqual([])
    await click('Show all open questions')
    expect(openQuestion()).toBe(FENCE)
  })
})

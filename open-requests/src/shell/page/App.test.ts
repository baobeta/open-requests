import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { Window as BrowserWindow } from 'happy-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { inventedPeople, makeCase, type Case } from '../../core/case.ts'
import { DRAFTS_PATH, LIST_PATH } from '../../core/localServer.ts'
import type { PageDrafts } from '../../core/pageDrafts.ts'
import { buildPageList } from '../../core/pageList.ts'
import type { ThreadResult } from '../../core/questions.ts'
import App from './App.vue'

const { mia, anna, paul } = inventedPeople

const ask = (id: string, day: string, from: typeof anna, quote: string, body = `Hello Mia,\n${quote}`): ThreadResult => {
  const { thread }: Case = makeCase(id, 'direct', 'Solar A', [{ day, from, to: [mia], body }])
  return { thread, answer: { outcome: 'checked', found: [{ emailId: `${id}-1`, quote, status: 'open' }] } }
}

const PRICE = 'What does it cost?'
const VISIT = 'When is the visit?'
const FENCE = 'How high is the fence?'
const HARMFUL = '<img src=x onerror=alert(1)>'

const list = buildPageList(
  [
    ask('price', '2026-11-02', anna, PRICE, `${HARMFUL}\n${PRICE}`),
    ask('visit', '2026-11-05', paul, VISIT),
    ask('fence', '2026-11-19', paul, FENCE),
  ],
  {
    finder: { kind: 'prepared' },
    mailboxName: 'invented emails',
    projects: [{ name: 'Solar A', otherNames: [] }],
    now: new Date('2026-11-20T09:00:00Z'),
  },
)

const idOf = (quote: string): string => list.items.find((item) => item.quote === quote)?.id ?? ''

const drafts: PageDrafts = {
  outcome: 'read',
  unlistedCount: 0,
  drafts: [
    {
      requestId: idOf(PRICE),
      nextStep: 'reply',
      messages: [{ name: anna.name, address: anna.address, hasAsked: true, text: `Hello Anna,\n${HARMFUL}` }],
      sources: [{ title: 'Price list', day: '2026-11-01', passages: [{ before: 'Total: ', question: '100 euros', after: '.' }] }],
      reason: 'The price list has it',
    },
    {
      requestId: idOf(VISIT),
      nextStep: 'ask',
      messages: [
        { name: 'Clara Voss', address: 'clara@crane.example', hasAsked: false, text: 'Hello Clara' },
        { name: paul.name, address: paul.address, hasAsked: true, text: 'Hello Paul' },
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

const openPage = async (screen: keyof typeof SCREENS) => {
  browser.setViewport({ width: SCREENS[screen], height: 900 })
  page = mount(App, { attachTo: document.body })
  await flushPromises()
}

const textOf = (selector: string): string => document.querySelector(selector)?.textContent?.trim() ?? ''
const openQuestion = (): string => textOf('#question-title')
const rows = (): string[] => [...document.querySelectorAll('[role="option"]')].map((row) => row.getAttribute('aria-label') ?? '')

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

const press = async (key: string) => {
  document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  await flushPromises()
}

beforeEach(() => {
  localStorage.clear()
  answers = { [LIST_PATH]: list, [DRAFTS_PATH]: drafts }
  vi.stubGlobal('fetch', answerRequest)
})

afterEach(() => {
  page.unmount()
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

  test('on a phone it shows the list, and a question covers it until the person goes back', async () => {
    await openPage('phone')
    expect(openQuestion()).toBe('')
    document.querySelector<HTMLElement>('[role="option"]')?.click()
    await flushPromises()
    expect(textOf('[role="dialog"] h2')).toBe(PRICE)
    await click('Back to the list')
    expect(openQuestion()).toBe('')
  })

  test.each(['computer', 'tablet', 'phone'] as const)('on a %s it always says where the list comes from', async (screen) => {
    await openPage(screen)
    expect(document.body.textContent).toContain('Invented emails')
    expect(document.body.textContent).toContain('Known answers for trying this page, not an AI result.')
  })

  test('a list that does not load can be tried again', async () => {
    answers = {}
    await openPage('computer')
    expect(textOf('h1')).toBe('The list did not load')
    answers = { [LIST_PATH]: list, [DRAFTS_PATH]: drafts }
    await click('Try again')
    await vi.waitFor(() => expect(openQuestion()).toBe(PRICE))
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

  test('sources stay closed until the person asks for them', async () => {
    await openPage('computer')
    expect(document.body.textContent).not.toContain('100 euros')
    await click('Show the sources (1)')
    expect(document.body.textContent).toContain('Total: 100 euros.')
    expect(findButton('Hide the sources (1)').getAttribute('aria-expanded')).toBe('true')
  })
})

describe('copying a message', () => {
  const copyWith = (write: () => Promise<void>) => {
    vi.stubGlobal('ClipboardItem', class {})
    vi.spyOn(navigator.clipboard, 'write').mockImplementation(write)
  }

  test('says for whom the copied message is', async () => {
    copyWith(async () => {})
    await openPage('computer')
    await click('Copy: message to Anna Roth')
    expect(findButton('Copied: message to Anna Roth').textContent).toContain('Copied')
  })

  test('never claims success when the browser refuses', async () => {
    copyWith(() => Promise.reject(new Error('refused')))
    await openPage('computer')
    await click('Copy: message to Anna Roth')
    expect(findButton('Copy: message to Anna Roth')).toBeDefined()
    expect(textOf('ol [role="status"]')).toBe('This browser did not allow copying. Select the text and copy it yourself.')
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

  test('waiting on the person who must be asked first takes one click', async () => {
    await openPage('computer')
    await click('Mark as answered')
    await click('Waiting on Clara Voss')
    await click('Waiting on someone1')
    expect(rows()).toEqual(['Paul Lind, Solar A, 15 days. When is the visit? Waiting on Clara Voss.'])
  })

  test('the person can name someone else', async () => {
    await openPage('computer')
    await click('Waiting on someone')
    const input = document.querySelector<HTMLInputElement>('input')
    if (!input) throw new Error('No field for the name')
    input.value = 'Tom Falk'
    input.dispatchEvent(new Event('input'))
    input.form?.dispatchEvent(new Event('submit', { cancelable: true }))
    await flushPromises()
    expect(document.body.textContent).toContain('Waiting on Tom Falk')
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

  test('says so when the browser cannot save it', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked')
    })
    await openPage('computer')
    await click('Mark as answered')
    expect(document.body.textContent).toContain('Your choices are not saved')
    expect(openQuestion()).toBe(VISIT)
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

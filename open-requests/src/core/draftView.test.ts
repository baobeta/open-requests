import { describe, expect, test } from 'vite-plus/test'
import { viewDraftsNote, viewPrepared } from './draftView.ts'
import type { PageDraft } from './pageDrafts.ts'

const anna = { name: 'Anna Roth', address: 'anna@client-a.example' }
const toAnna = { ...anna, copyTo: null, wish: null, isAnswer: true, text: 'Hello Anna,\n\nwe asked Joris.' }
const toJoris = { name: 'Joris Maas', address: 'joris@pipe-planning.example', copyTo: null, wish: null, isAnswer: false, text: 'Hello Joris' }

const depth = { before: '18 boreholes, each ', question: '140 metres', after: ' deep.' }

const reply: PageDraft = {
  requestId: 'a',
  nextStep: 'reply',
  messages: [toAnna],
  sources: [{ title: 'Borehole test', day: '2026-11-13', passages: [depth] }],
  reason: 'The report has the final depth',
}
const ask: PageDraft = { ...reply, nextStep: 'ask', messages: [toAnna, toJoris] }
const person: PageDraft = { ...reply, nextStep: 'person', messages: [], sources: [], reason: 'Only you can set the price' }

const view = (draft: PageDraft | undefined) => viewPrepared(draft, anna, [])

describe('a reply that is ready', () => {
  test('is one card with everything that is needed to send it', () => {
    expect(view(reply)).toMatchObject({
      intro: null,
      cards: [
        {
          kind: 'written-by-ai',
          note: 'Written by AI. Check it before you copy.',
          step: null,
          receiver: 'Anna Roth',
          address: 'anna@client-a.example',
          text: 'Hello Anna,\n\nwe asked Joris.',
          copyNote: '',
          messageId: 'answer',
          copy: { text: 'Copy message', label: 'Copy message to Anna Roth', status: '', outcome: null },
        },
      ],
    })
  })

  test('does not repeat the address when the name is not known, but can still be copied', () => {
    const { address } = anna
    const [card] = view({ ...reply, messages: [{ ...toAnna, name: address }] }).cards
    expect(card).toMatchObject({ receiver: address, address: '', messageId: 'answer', copy: { outcome: null } })
  })
})

describe('a question where someone else must be asked first', () => {
  test('says why, and has two steps: first the person who can help, then the person who asked', () => {
    expect(view(ask)).toMatchObject({
      intro: 'The report has the final depth.',
      cards: [
        { kind: 'written-by-ai', step: 'First, ask Joris Maas', receiver: 'Joris Maas', text: 'Hello Joris' },
        { kind: 'written-by-ai', step: 'Then, tell Anna Roth', receiver: 'Anna Roth' },
      ],
    })
  })

  test('has no steps when the person who can help is missing', () => {
    expect(view({ ...ask, messages: [toAnna] }).cards).toMatchObject([{ step: null, receiver: 'Anna Roth' }])
  })
})

describe('a question with nothing prepared', () => {
  const nothingPrepared = {
    kind: 'nothing-prepared',
    note: 'Nothing prepared. Write this reply yourself.',
    step: null,
    receiver: 'Anna Roth',
    address: 'anna@client-a.example',
    copyNote: '',
    messageId: null,
    copy: null,
  }

  test('shows who gets the reply and why nothing was prepared', () => {
    expect(view(person)).toEqual({
      intro: null,
      cards: [{ ...nothingPrepared, text: 'Only you can set the price.' }],
      sources: null,
    })
  })

  test('says what to do when there is no draft', () => {
    expect(view(undefined)).toEqual({
      intro: null,
      cards: [
        {
          ...nothingPrepared,
          text: 'No reply was prepared for this question. Read the email and answer it yourself.',
        },
      ],
      sources: null,
    })
  })

  test('does not repeat the address when the name is not known', () => {
    const { address } = anna
    const { cards } = viewPrepared(undefined, { name: address, address }, [])
    expect(cards).toMatchObject([{ receiver: address, address: '' }])
  })
})

describe('the sources', () => {
  test('are named in one line and can be read in full', () => {
    expect(view(reply).sources).toEqual({
      label: 'Facts taken from: Borehole test, 13 November',
      list: [{ title: 'Borehole test', day: '13 November 2026', passages: [depth] }],
    })
  })

  test('are separated in the line when there are several', () => {
    const email = { title: 'Email from Sanne de Wit', day: '2026-12-21', passages: [depth] }
    expect(view({ ...reply, sources: [...reply.sources, email] }).sources?.label).toBe(
      'Facts taken from: Borehole test, 13 November; Email from Sanne de Wit, 21 December',
    )
  })

  test('have no line when there are none', () => {
    expect(view({ ...reply, sources: [] }).sources).toBeNull()
  })

  test.each([null, 'no day'])('with the day %s show no day', (day) => {
    const { sources } = view({ ...reply, sources: [{ title: 'Note', day, passages: [depth] }] })
    expect(sources).toMatchObject({ label: 'Facts taken from: Note', list: [{ day: '' }] })
  })
})

describe('copying', () => {
  const copied = { requestId: 'a', messageId: 'question' as const, outcome: 'copied' as const }

  test('says who the message is for before and after', () => {
    expect(viewPrepared(ask, anna, [copied]).cards.map(({ copy }) => copy)).toEqual([
      {
        text: 'Copied',
        label: 'Copied: message to Joris Maas',
        status: 'Copied: message to Joris Maas',
        outcome: 'copied',
      },
      { text: 'Copy message', label: 'Copy message to Anna Roth', status: '', outcome: null },
    ])
  })

  test('is found by the kind of message, also when no address is shown', () => {
    const draft = { ...ask, messages: [toAnna, { ...toJoris, name: toJoris.address }] }
    const { cards } = viewPrepared(draft, anna, [copied])
    expect(cards.map(({ copy }) => copy?.outcome)).toEqual(['copied', null])
  })

  test('says who gets a copy and which words asked for it', () => {
    const copyTo = { name: 'Eva Lund', address: 'eva@client-a.example' }
    const wish = { words: 'please copy Eva', laterWords: [] }
    const [card] = view({ ...reply, messages: [{ ...toAnna, copyTo, wish }] }).cards
    expect(card?.copyNote).toBe('Copy to: Eva Lund (eva@client-a.example), who wrote: “please copy Eva”')
  })

  test('asks to check the receiver when the words that name a copy were not found', () => {
    const copyTo = { name: 'Eva Lund', address: 'eva@client-a.example' }
    const [card] = view({ ...reply, messages: [{ ...toAnna, copyTo }] }).cards
    expect(card?.copyNote).toContain('Check who should get this message.')
  })

  test('shows both messages as copied when both were copied', () => {
    const { cards } = viewPrepared(ask, anna, [copied, { ...copied, messageId: 'answer' }])
    expect(cards.map(({ copy }) => copy?.text)).toEqual(['Copied', 'Copied'])
  })

  test('says what to do when the browser blocks it', () => {
    const { cards } = viewPrepared(reply, anna, [{ ...copied, messageId: 'answer', outcome: 'failed' }])
    expect(cards[0]?.copy).toEqual({
      text: 'Copy message',
      label: 'Copy message to Anna Roth',
      status: 'This browser did not allow copying. Select the text and copy it yourself.',
      outcome: 'failed',
    })
  })

  test('does not confirm a message to the same person about another question', () => {
    const { cards } = viewPrepared(ask, anna, [{ ...copied, requestId: 'b' }])
    expect(cards.map(({ copy }) => copy?.outcome)).toEqual([null, null])
  })
})

describe('the note about drafts', () => {
  test('explains how to prepare drafts and that it costs money', () => {
    const note = viewDraftsNote({ outcome: 'read', drafts: [], unlistedCount: 0 })
    expect(note?.text).toMatch(/npm run agent.*costs money/)
  })

  test('disappears as soon as every saved draft is shown', () => {
    expect(viewDraftsNote({ outcome: 'read', drafts: [reply], unlistedCount: 0 })).toBeNull()
  })

  test('says that some saved drafts are missing, also when others are shown', () => {
    expect(viewDraftsNote({ outcome: 'read', drafts: [reply], unlistedCount: 16 })?.title).toBe('16 saved drafts are not shown')
  })

  test.each([
    [1, '1 saved draft is not shown', /^It belongs to a question that is not on this list\./],
    [3, '3 saved drafts are not shown', /^They belong to questions that are not on this list\./],
  ])('says that %i saved drafts belong to questions that are not listed', (unlistedCount, title, text) => {
    expect(viewDraftsNote({ outcome: 'read', drafts: [], unlistedCount })).toEqual({
      title,
      text: expect.stringMatching(text),
    })
  })

  test('says that the drafts could not be read, and why', () => {
    expect(viewDraftsNote({ outcome: 'broken', reason: 'Not a list' })).toEqual({
      title: 'The drafts could not be read',
      text: 'Not a list. The list of questions is still complete.',
    })
  })
})

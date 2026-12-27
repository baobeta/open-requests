import { describe, expect, test } from 'vitest'
import { describeNextStep, viewDraft, viewDraftsNote } from './draftView.ts'
import type { PageDraft } from './pageDrafts.ts'

const toAnna = { name: 'Anna Roth', address: 'anna@client-a.example', hasAsked: true, text: 'Hello Anna,\n\nwe asked Joris.' }
const toJoris = { name: 'Joris Maas', address: 'joris@pipe-planning.example', hasAsked: false, text: 'Hello Joris' }

const reply: PageDraft = {
  requestId: 'a',
  nextStep: 'reply',
  messages: [toAnna],
  sources: [{ title: 'Borehole test', day: '2026-11-13', quote: '140 metres' }],
  reason: 'The report has the final depth',
}
const ask: PageDraft = { ...reply, nextStep: 'ask', messages: [toAnna, toJoris] }
const person: PageDraft = { ...reply, nextStep: 'person', messages: [], sources: [] }

describe('the next step', () => {
  test.each([
    [reply, 'Reply is ready'],
    [ask, 'Ask Joris Maas first'],
    [person, 'You decide'],
  ])('is said in plain words', (draft, words) => {
    expect(describeNextStep(draft)).toBe(words)
    expect(viewDraft(draft, null).nextStep).toBe(words)
    expect(viewDraft(draft, null).jumpLabel.startsWith(`${words}. Show`)).toBe(true)
  })

  test('does not promise a draft when there is only a reason', () => {
    expect(viewDraft(person, null).jumpLabel).toBe('You decide. Show why')
  })

  test('still makes sense when the person who can help is missing', () => {
    expect(describeNextStep({ ...ask, messages: [toAnna] })).toBe('Ask someone else first')
  })
})

test('shows the message to the person who can help before the one to the client', () => {
  expect(viewDraft(ask, null).messages.map(({ receiver }) => receiver)).toEqual(['Joris Maas', 'Anna Roth'])
})

test('keeps the line breaks of a message', () => {
  expect(viewDraft(reply, null).messages[0]?.text).toBe('Hello Anna,\n\nwe asked Joris.')
})

test('shows the reason and each source with its day', () => {
  expect(viewDraft(reply, null)).toMatchObject({
    reason: 'The report has the final depth.',
    sources: [{ title: 'Borehole test', day: '13 November 2026', quote: '“140 metres”' }],
  })
})

test.each([
  [null, ''],
  ['no day', ''],
])('a source with the day %s shows no day', (day, shown) => {
  const draft = { ...reply, sources: [{ title: 'Note', day, quote: 'Fence' }] }
  expect(viewDraft(draft, null).sources[0]?.day).toBe(shown)
})

test.each([reply, ask, person])('says that AI wrote it, that nothing was sent and that it must be read', (draft) => {
  const { note } = viewDraft(draft, null)
  expect(note).toMatch(/AI wrote this/)
  expect(note).toMatch(/not sent|nothing was sent/i)
  expect(note).toMatch(/read/i)
})

describe('copying', () => {
  test('confirms only the message that was copied', () => {
    const { messages } = viewDraft(ask, { requestId: 'a', address: toJoris.address, outcome: 'copied' })
    expect(messages).toMatchObject([
      { copyLabel: 'Copied', copyStatus: expect.stringContaining('stays on the list') },
      { copyLabel: 'Copy', copyStatus: '' },
    ])
  })

  test('says what to do when the browser blocks it', () => {
    const { messages } = viewDraft(reply, { requestId: 'a', address: toAnna.address, outcome: 'failed' })
    expect(messages).toMatchObject([{ copyLabel: 'Copy', copyStatus: expect.stringContaining('Select the text') }])
  })

  test('does not confirm a message to the same person about another question', () => {
    const { messages } = viewDraft(reply, { requestId: 'b', address: toAnna.address, outcome: 'copied' })
    expect(messages).toMatchObject([{ copyLabel: 'Copy', copyStatus: '' }])
  })
})

describe('the note about drafts', () => {
  test('explains how to prepare drafts and that it costs money', () => {
    const note = viewDraftsNote({ outcome: 'read', drafts: [] })
    expect(note?.text).toMatch(/npm run agent.*costs money/)
  })

  test('disappears as soon as there is a draft', () => {
    expect(viewDraftsNote({ outcome: 'read', drafts: [reply] })).toBeNull()
  })

  test('says that the drafts could not be read, and why', () => {
    expect(viewDraftsNote({ outcome: 'broken', reason: 'Not a list' })).toEqual({
      title: 'The drafts could not be read',
      text: expect.stringContaining('Reason: Not a list.'),
    })
  })
})

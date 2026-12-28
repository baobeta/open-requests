import { describe, expect, test } from 'vitest'
import { describeNextStep, viewDraft, viewDraftsNote } from './draftView.ts'
import type { PageDraft, PageDraftMessage } from './pageDrafts.ts'

const toAnna = { name: 'Anna Roth', address: 'anna@client-a.example', copyTo: null, wish: null, isAnswer: true, text: 'Hello Anna,\n\nwe asked Joris.' }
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

describe('a message with somebody in copy', () => {
  const copyTo = { name: 'Anna Roth', address: 'anna@client-a.example' }
  const copyNoteOf = (wish: PageDraftMessage['wish']) =>
    viewDraft({ ...reply, messages: [{ ...toJoris, copyTo, wish, isAnswer: true }] }, null).messages[0]?.copyNote

  test('says who is in copy and quotes their words without calling them a wish', () => {
    expect(copyNoteOf({ words: 'Please answer Joris directly.', laterWords: [] })).toBe(
      'Copy to: Anna Roth (anna@client-a.example), who wrote: “Please answer Joris directly.”',
    )
  })

  test('also shows what the person wrote later about who gets the answer', () => {
    expect(copyNoteOf({ words: 'Please answer Joris directly.', laterWords: ['Sorry, send it to me.', 'Thanks to Joris.'] })).toBe(
      'Copy to: Anna Roth (anna@client-a.example), who wrote: “Please answer Joris directly.” Later they wrote: “Sorry, send it to me.” “Thanks to Joris.” Check who should get this message.',
    )
  })

  test('says that the words were not found', () => {
    expect(copyNoteOf(null)).toBe(
      'Copy to: Anna Roth (anna@client-a.example). Their words that name this receiver were not found. Check who should get this message.',
    )
  })

  test('says nothing about a copy when there is none', () => {
    expect(viewDraft(reply, null).messages[0]?.copyNote).toBe('')
  })
})

test('keeps the line breaks of a message', () => {
  expect(viewDraft(reply, null).messages[0]?.text).toBe('Hello Anna,\n\nwe asked Joris.')
})

test('shows the reason and each source with its day', () => {
  expect(viewDraft(reply, null)).toMatchObject({
    reason: 'The report has the final depth.',
    sources: [{ title: 'Borehole test', day: '13 November 2026', passages: [depth] }],
  })
})

test.each([
  [null, ''],
  ['no day', ''],
])('a source with the day %s shows no day', (day, shown) => {
  const draft = { ...reply, sources: [{ title: 'Note', day, passages: [depth] }] }
  expect(viewDraft(draft, null).sources[0]?.day).toBe(shown)
})

test.each([reply, ask, person])('says that AI wrote it, that nothing was sent and that it must be read', (draft) => {
  const { note } = viewDraft(draft, null)
  expect(note).toMatch(/AI wrote this/)
  expect(note).toMatch(/not sent|nothing was sent/i)
  expect(note).toMatch(/read/i)
})

describe('copying', () => {
  test.each([reply, ask])('the note says from the start that copying sends and clears nothing', (draft) => {
    const { note } = viewDraft(draft, null)
    expect(note).toMatch(/copying sends nothing/i)
    expect(note).toMatch(/stays on the list/)
    expect(viewDraft(draft, { requestId: 'a', messageId: 'answer', outcome: 'copied' }).note).toBe(note)
  })

  test('there is nothing about copying without a message', () => {
    expect(viewDraft(person, null).note).not.toMatch(/copy/i)
  })

  test('confirms only the message that was copied', () => {
    const { messages } = viewDraft(ask, { requestId: 'a', messageId: 'question', outcome: 'copied' })
    expect(messages).toMatchObject([
      { copyLabel: 'Copied', copyStatus: 'Copied', hasCopyFailed: false },
      { copyLabel: 'Copy', copyStatus: '', hasCopyFailed: false },
    ])
  })

  test('says what to do when the browser blocks it', () => {
    const { messages } = viewDraft(reply, { requestId: 'a', messageId: 'answer', outcome: 'failed' })
    expect(messages).toMatchObject([
      { copyLabel: 'Copy', copyStatus: expect.stringContaining('Select the text'), hasCopyFailed: true },
    ])
  })

  test('confirms only one of two messages to the same person', () => {
    const answerToJoris = { ...toJoris, copyTo: { name: toAnna.name, address: toAnna.address }, isAnswer: true }
    const { messages } = viewDraft({ ...ask, messages: [answerToJoris, toJoris] }, { requestId: 'a', messageId: 'answer', outcome: 'copied' })
    expect(messages.map(({ copyLabel }) => copyLabel)).toEqual(['Copy', 'Copied'])
  })

  test('says aloud which of two messages to the same person a button copies', () => {
    const answerToJoris = { ...toJoris, copyTo: { name: toAnna.name, address: toAnna.address }, isAnswer: true }
    const { messages } = viewDraft({ ...ask, messages: [answerToJoris, toJoris] }, { requestId: 'a', messageId: 'answer', outcome: 'copied' })
    expect(messages.map(({ spokenCopyLabel }) => spokenCopyLabel)).toEqual(['Copy: question to Joris Maas', 'Copied: answer to Joris Maas'])
  })

  test('does not confirm a message to the same person about another question', () => {
    const { messages } = viewDraft(reply, { requestId: 'b', messageId: 'answer', outcome: 'copied' })
    expect(messages).toMatchObject([{ copyLabel: 'Copy', copyStatus: '' }])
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
    [1, '1 saved draft is not shown', /^It belongs to a question that this finder does not list\./],
    [3, '3 saved drafts are not shown', /^They belong to questions that this finder does not list\./],
  ])('says that %i saved drafts belong to questions that are not listed', (unlistedCount, title, text) => {
    expect(viewDraftsNote({ outcome: 'read', drafts: [], unlistedCount })).toEqual({
      title,
      text: expect.stringMatching(text),
    })
  })

  test('says that the drafts could not be read, and why', () => {
    expect(viewDraftsNote({ outcome: 'broken', reason: 'Not a list' })).toEqual({
      title: 'The drafts could not be read',
      text: 'Not a list. The list below does not need the drafts.',
    })
  })
})

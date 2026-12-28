import { describe, expect, test } from 'vite-plus/test'
import { describeNextStep, viewDraft, viewDraftsNote, viewEarlierDraft } from './draftView.ts'
import type { PageDraft, PageDraftMessage, PageDrafts } from './pageDrafts.ts'
import type { CopyResult } from './pageState.ts'

const anna = { name: 'Anna Roth', address: 'anna@client-a.example' }
const toAnna = { ...anna, copyTo: null, wish: null, isAnswer: true, text: 'Hello Anna,\n\nwe asked Joris.' }
const toJoris = {
  name: 'Joris Maas',
  address: 'joris@pipe-planning.example',
  copyTo: null,
  wish: null,
  isAnswer: false,
  text: 'Hello Joris',
}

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

const drafts: PageDrafts = {
  outcome: 'read',
  drafts: [reply],
  unlistedCount: 0,
  roles: [{ address: 'joris@pipe-planning.example', role: 'outside partner' }],
}

const viewDraftInUtc = (draft: PageDraft, shown: PageDrafts, copyResults: CopyResult[]) =>
  viewDraft(draft, shown, copyResults, 'UTC')
const viewEarlierDraftInUtc = (draft: PageDraft, shown: PageDrafts, copyResults: CopyResult[]) =>
  viewEarlierDraft(draft, shown, copyResults, 'UTC')
const view = (draft: PageDraft) => viewDraftInUtc(draft, drafts, [])

describe('the next step', () => {
  test.each([
    [reply, 'Reply is ready', 'The reply to Anna Roth is ready'],
    [ask, 'Ask Joris Maas first', 'Ask Joris Maas first, then tell Anna Roth'],
    [person, 'You decide', 'You decide'],
  ])('is said in plain words, with a kind for its colour', (draft, sign, title) => {
    expect(describeNextStep(draft)).toBe(sign)
    expect(view(draft)).toMatchObject({ kind: draft.nextStep, title })
  })

  test('still makes sense when a person is missing', () => {
    expect(describeNextStep({ ...ask, messages: [toAnna] })).toBe('Ask someone else first')
    expect(view({ ...ask, messages: [toJoris] }).title).toBe('Ask Joris Maas first')
    expect(view({ ...reply, messages: [] }).title).toBe('Reply is ready')
  })
})

describe('a draft of a question that is already waiting or cleared', () => {
  test.each([
    [reply, 'Message to Anna Roth'],
    [ask, 'Messages to Joris Maas and Anna Roth'],
    [person, 'This needed your decision'],
  ])('no longer sounds like something to do', (draft, title) => {
    expect(viewEarlierDraftInUtc(draft, drafts, [])).toEqual({ ...view(draft), label: 'Prepared earlier', title })
  })
})

describe('the messages', () => {
  test('are two numbered steps: first the person who can help, then the person who asked', () => {
    expect(view(ask).messages).toMatchObject([
      { stepNumber: 1, heading: 'To Joris Maas' },
      { stepNumber: 2, heading: 'To Anna Roth' },
    ])
  })

  test('a single reply has no number', () => {
    expect(view(reply).messages).toMatchObject([{ stepNumber: null, heading: 'To Anna Roth' }])
  })

  test('show the role when it is known, and the address', () => {
    expect(view(ask).messages.map(({ details }) => details)).toEqual([
      'outside partner, joris@pipe-planning.example',
      'anna@client-a.example',
    ])
  })

  test('do not repeat the address when the name is not known', () => {
    const { address } = toAnna
    expect(view({ ...reply, messages: [{ ...toAnna, name: address }] }).messages).toMatchObject([
      { heading: `To ${address}`, details: '' },
    ])
  })

  test('keep their line breaks', () => {
    expect(view(reply).messages[0]?.text).toBe('Hello Anna,\n\nwe asked Joris.')
  })
})

describe('a message with somebody in copy', () => {
  const copyNoteOf = (wish: PageDraftMessage['wish']) =>
    view({ ...reply, messages: [{ ...toJoris, isAnswer: true, copyTo: anna, wish }] }).messages[0]?.copyNote

  test('says who gets the copy and which words asked for it', () => {
    expect(copyNoteOf({ words: 'Please answer Joris directly.', laterWords: [] })).toBe(
      'Copy to: Anna Roth (anna@client-a.example), who wrote: “Please answer Joris directly.”',
    )
  })

  test('shows what the person wrote later, and asks to check the receiver', () => {
    expect(copyNoteOf({ words: 'Please answer Joris.', laterWords: ['Joris is away.'] })).toBe(
      'Copy to: Anna Roth (anna@client-a.example), who wrote: “Please answer Joris.” Later they wrote: “Joris is away.” Check who should get this message.',
    )
  })

  test('asks to check the receiver when the words were not found', () => {
    expect(copyNoteOf(null)).toContain('Check who should get this message.')
  })

  test('says nothing about a copy when nobody gets one', () => {
    expect(view(reply).messages[0]?.copyNote).toBe('')
  })
})

test('shows the reason', () => {
  expect(view(reply).reason).toBe('The report has the final depth.')
  expect(view({ ...reply, reason: 'The note of 2026-10-30 has it' }).reason).toBe('The note of 30 October has it.')
})

describe('the sources', () => {
  test('are behind a button that says how many there are', () => {
    expect(view(reply).sources).toEqual({
      showLabel: 'Show the sources (1)',
      hideLabel: 'Hide the sources (1)',
      list: [{ title: 'Borehole test', day: '13 November 2026', passages: [depth] }],
    })
  })

  test('have no button when there are none', () => {
    expect(view(person).sources).toBeNull()
  })

  test('have the day of the person who looks, and a day without a time stays as it is', () => {
    const daysOf = (day: string) =>
      viewDraft({ ...reply, sources: [{ title: 'Note', day, passages: [depth] }] }, drafts, [], 'Asia/Tokyo').sources
        ?.list[0]?.day
    expect(daysOf('2026-11-13T15:00:00.000Z')).toBe('14 November 2026')
    expect(daysOf('2026-11-13')).toBe('13 November 2026')
  })

  test.each([
    [null, ''],
    ['no day', ''],
  ])('with the day %s show no day', (day, shown) => {
    const draft = { ...reply, sources: [{ title: 'Note', day, passages: [depth] }] }
    expect(view(draft).sources?.list[0]?.day).toBe(shown)
  })
})

test.each([reply, ask])(
  'says under a message that AI wrote it, that nothing is sent and that it must be checked',
  (draft) => {
    expect(view(draft).note).toBe('Written by AI. Nothing is sent. Check it before you send it.')
  },
)

test('says nothing about sending when there is no message', () => {
  expect(view(person).note).toBe('Written by AI. Nothing is sent. Read the emails before you decide.')
})

describe('copying', () => {
  const copied = { requestId: 'a', messageId: 'question' as const, part: 'text' as const, outcome: 'copied' as const }

  test('says who the message is for before and after', () => {
    expect(viewDraftInUtc(ask, drafts, [copied]).messages).toMatchObject([
      {
        copyText: 'Copied',
        copyLabel: 'Copied: message 1 to Joris Maas',
        copyStatus: 'Copied: message 1 to Joris Maas',
        copyOutcome: 'copied',
      },
      { copyText: 'Copy', copyLabel: 'Copy: message 2 to Anna Roth', copyStatus: '', copyOutcome: null },
    ])
  })

  test('has no number in its name when there is only one message', () => {
    expect(view(reply).messages[0]?.copyLabel).toBe('Copy: message to Anna Roth')
  })

  test('tells two messages to the same person apart', () => {
    const answerToJoris = { ...toJoris, copyTo: anna, isAnswer: true }
    const { messages } = viewDraftInUtc({ ...ask, messages: [answerToJoris, toJoris] }, drafts, [
      { ...copied, messageId: 'answer' },
    ])
    expect(messages).toMatchObject([
      { messageId: 'question', copyLabel: 'Copy: message 1 to Joris Maas' },
      { messageId: 'answer', copyLabel: 'Copied: message 2 to Joris Maas' },
    ])
  })

  test('shows both steps as copied when both were copied', () => {
    const { messages } = viewDraftInUtc(ask, drafts, [copied, { ...copied, messageId: 'answer' }])
    expect(messages.map(({ copyText }) => copyText)).toEqual(['Copied', 'Copied'])
  })

  test('says for the address on its own that it was copied', () => {
    const [message] = viewDraftInUtc(ask, drafts, [{ ...copied, part: 'address' }]).messages
    expect(message).toMatchObject({
      copyText: 'Copy',
      addressCopy: {
        address: 'joris@pipe-planning.example',
        label: 'Copied: the address of Joris Maas',
        status: 'Copied: the address of Joris Maas',
        outcome: 'copied',
      },
    })
    expect(viewDraftInUtc(ask, drafts, [copied]).messages[0]?.addressCopy).toMatchObject({
      label: 'Copy the address of Joris Maas',
      status: '',
      outcome: null,
    })
  })

  test('says what to do when the browser blocks it', () => {
    const { messages } = viewDraftInUtc(reply, drafts, [{ ...copied, messageId: 'answer', outcome: 'failed' }])
    expect(messages).toMatchObject([
      { copyText: 'Copy', copyStatus: expect.stringContaining('Select the text'), copyOutcome: 'failed' },
    ])
  })

  test('does not confirm a message to the same person about another question', () => {
    const { messages } = viewDraftInUtc(ask, drafts, [{ ...copied, requestId: 'b' }])
    expect(messages).toMatchObject([{ copyText: 'Copy', copyStatus: '' }, { copyText: 'Copy' }])
  })
})

describe('the note about drafts', () => {
  test('explains how to prepare drafts and that it costs money', () => {
    const note = viewDraftsNote({ outcome: 'read', drafts: [], unlistedCount: 0 })
    expect(note?.text).toMatch(/vp run agent.*costs money/)
  })

  test('disappears as soon as every prepared reply is shown', () => {
    expect(viewDraftsNote({ outcome: 'read', drafts: [reply], unlistedCount: 0 })).toBeNull()
  })

  test('says that some saved drafts are missing, also when others are shown', () => {
    expect(viewDraftsNote({ outcome: 'read', drafts: [reply], unlistedCount: 16 })?.title).toBe(
      '16 prepared replies are not shown',
    )
  })

  test.each([
    [1, '1 prepared reply is not shown', /^It belongs to a question that is not on this list\./],
    [3, '3 prepared replies are not shown', /^They belong to questions that are not on this list\./],
  ])('says that %i saved drafts belong to questions that are not listed', (unlistedCount, title, text) => {
    expect(viewDraftsNote({ outcome: 'read', drafts: [], unlistedCount })).toEqual({
      title,
      text: expect.stringMatching(text),
    })
  })

  test('says that the drafts could not be read, and why', () => {
    expect(viewDraftsNote({ outcome: 'broken', reason: 'Not a list' })).toEqual({
      title: 'The prepared replies could not be read',
      text: 'Not a list. The list of questions is still complete.',
    })
  })
})

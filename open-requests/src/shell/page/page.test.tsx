import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import type { DraftView } from '../../core/draftView.ts'
import type { RowView, ThreadView } from '../../core/pageView.ts'
import { Rows } from './Rows.tsx'
import { Thread } from './Thread.tsx'

const thread: ThreadView = {
  id: 'x',
  subject: { before: '<img src=x>', question: '', after: '' },
  summary: null,
  warning: { title: 'Check this', text: 'Read it yourself' },
  waitsOn: '',
  canBeCleared: true,
  emails: [
    {
      id: 'x-1',
      from: 'Anna Roth',
      address: 'anna@client-a.example',
      recipients: 'To Mia Berg',
      sentOn: 'Monday 2 November 2026',
      isOutside: true,
      body: { before: '<script>alert(1)</script> ', question: 'When?', after: '' },
    },
  ],
  draft: null,
}

const draft: DraftView = {
  nextStep: 'Reply is ready',
  jumpLabel: 'Reply is ready. Show the draft',
  reason: 'The sheet has the day.',
  note: 'AI wrote this and it was not sent.',
  messages: [
    {
      id: 'answer',
      receiver: 'Anna Roth',
      address: 'anna@client-a.example',
      copyNote: '',
      text: 'Hello Anna,\n\n<img src=x onerror=alert(1)>',
      copyLabel: 'Copied',
      spokenCopyLabel: 'Copied: answer to Anna Roth',
      copyStatus: 'Copied',
      hasCopyFailed: false,
    },
  ],
  sources: [{ title: 'Schedule <b>', day: '2 November 2026', passages: [{ before: 'We do not know if ', question: '3 December', after: ' is free. <b>' }] }],
}

const row: RowView = {
  id: 'x',
  askedBy: 'Anna Roth',
  question: '“When?”',
  project: 'Solar A',
  wait: '9 days',
  shareOfLongestWait: 0.5,
  isLongWait: false,
  note: 'Check this',
  draftSign: 'Reply is ready',
  isSelected: true,
}

const showThread = (change: Partial<ThreadView> = {}, isNaming = false): string =>
  renderToStaticMarkup(
    <Thread
      thread={{ ...thread, ...change }}
      isScrollable={false}
      isNaming={isNaming}
      onStartNaming={vi.fn()}
      onStopNaming={vi.fn()}
      onMark={vi.fn()}
      onCopy={vi.fn()}
      onClose={vi.fn()}
    />,
  )

test('email text can never run as part of the page', () => {
  const page = showThread()
  expect(page).not.toMatch(/<script|<img/)
  expect(page).toContain('&lt;script&gt;alert(1)&lt;/script&gt; <mark>When?</mark>')
})

test('a thread that could not be checked has nothing to clear', () => {
  expect(showThread()).toContain('Not a question')
  expect(showThread({ canBeCleared: false })).not.toContain('Not a question')
})

test('the form shows the current name, and the actions return when it closes', () => {
  const form = showThread({ waitsOn: 'Tom Falk' }, true)
  expect(form).toContain('value="Tom Falk"')
  expect(form).not.toContain('Put back')
  expect(showThread({ waitsOn: 'Tom Falk' })).toContain('Put back')
})

test('only the selected row opens its thread', () => {
  const page = renderToStaticMarkup(
    <Rows rows={[row, { ...row, id: 'y', isSelected: false }]} onSelect={vi.fn()} openThread={<p>The thread</p>} />,
  )
  expect(page.match(/The thread/g)).toHaveLength(1)
  expect(page).toContain('Check this')
  expect(page).toContain('Reply is ready')
})

test('draft text can never run as part of the page and keeps its lines', () => {
  const page = showThread({ draft })
  expect(page).not.toMatch(/<script|<img|<b>/)
  expect(page).toContain('Hello Anna,\n\n&lt;img src=x onerror=alert(1)&gt;')
})

test('a draft shows its receiver, sources, reason and warning before the buttons', () => {
  const page = showThread({ draft })
  for (const words of ['Anna Roth', 'anna@client-a.example', 'Schedule', 'We do not know if <mark>3 December</mark> is free.', draft.reason, draft.note])
    expect(page).toContain(words)
  expect(page.indexOf(draft.note)).toBeLessThan(page.indexOf('Not a question'))
})

test('the copy and the wish stand next to the receiver, above the text', () => {
  const [message] = draft.messages
  const copyNote = 'Copy to: Eva Lund (eva@client-a.example), who wrote: “Send it to <b>Anna</b>”'
  const page = showThread({ draft: { ...draft, messages: [{ ...message!, copyNote }] } })
  expect(page).toContain('<p class="draft-copy">Copy to: Eva Lund (eva@client-a.example), who wrote: “Send it to &lt;b&gt;Anna&lt;/b&gt;”</p>')
  expect(page.indexOf('Copy to: Eva')).toBeLessThan(page.indexOf('Hello Anna'))
  expect(showThread({ draft })).not.toContain('Copy to:')
})

test('the copy button says aloud which message it copies', () => {
  expect(showThread({ draft })).toContain('aria-label="Copied: answer to Anna Roth"')
})

test('a successful copy is only read aloud, and a failed copy is shown', () => {
  const [message] = draft.messages
  const showCopy = (change: object) => showThread({ draft: { ...draft, messages: [{ ...message!, ...change }] } })
  expect(showCopy({})).toContain('<p role="status" class="only-read-aloud">Copied</p>')
  expect(showCopy({ copyStatus: 'Select the text', hasCopyFailed: true })).toContain('<p role="status">Select the text</p>')
})

test('nothing about a draft appears without one', () => {
  expect(showThread()).not.toMatch(/draft|AI wrote/i)
})

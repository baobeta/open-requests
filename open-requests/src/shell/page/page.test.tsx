import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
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
})

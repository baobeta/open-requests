import { expect, test } from 'vite-plus/test'
import { chooseMailbox } from './mailboxChoice.ts'

const failed = (words: string) => ({ outcome: 'failed', reason: expect.stringContaining(words) })

test.each([
  ['the invented emails with the usual finder', { mailbox: 'invented' }, { mailbox: 'invented', finder: 'prepared' }],
  [
    'the invented emails with another finder',
    { mailbox: 'invented', finder: 'rules' },
    { mailbox: 'invented', finder: 'rules' },
  ],
  ['the mailbox of each person with the free word rules', { mailbox: 'gmail' }, { mailbox: 'gmail', finder: 'rules' }],
  [
    'the mailbox of each person when the free finder is named',
    { mailbox: 'gmail', finder: 'rules' },
    { mailbox: 'gmail', finder: 'rules' },
  ],
])('shows %s', (_name, wish, choice) => {
  expect(chooseMailbox(wish, 'prepared')).toEqual({ outcome: 'chosen', ...choice })
})

test('the fetched emails of earlier versions are unknown', () => {
  expect(chooseMailbox({ mailbox: 'fetched' }, 'prepared')).toEqual(
    failed('Unknown mailbox: fetched. Use invented or gmail'),
  )
})

test.each(['prepared', 'claude-some-model'])(
  'the emails of several people are only checked with the free finder, not with %s',
  (finder) => {
    expect(chooseMailbox({ mailbox: 'gmail', finder }, 'prepared')).toEqual(failed('--finder rules'))
  },
)

test('a typing mistake is refused', () => {
  expect(chooseMailbox({ mailbox: 'fetchd' }, 'prepared')).toEqual(failed('Unknown mailbox: fetchd'))
  expect(chooseMailbox({ mailbox: 'gmail', finder: 'ruels' }, 'prepared')).toEqual(failed('Unknown finder: ruels'))
  expect(chooseMailbox({ mailbox: 'invented', finder: 'ruels' }, 'prepared')).toEqual(failed('Unknown finder: ruels'))
})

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
  ['fetched emails with the free word rules', { mailbox: 'fetched' }, { mailbox: 'fetched', finder: 'rules' }],
  [
    'fetched emails with Claude only by name',
    { mailbox: 'fetched', finder: 'claude-some-model' },
    { mailbox: 'fetched', finder: 'claude-some-model' },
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

test('prepared answers do not know fetched emails', () => {
  expect(chooseMailbox({ mailbox: 'fetched', finder: 'prepared' }, 'prepared')).toEqual(
    failed('only knows the invented emails'),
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

import { expect, test } from 'vite-plus/test'
import { checkMailbox } from './checkMailbox.ts'
import { inventedMailbox } from './mailbox.ts'

test('builds the list of a mailbox and logs only counts', async () => {
  const logs: string[] = []
  const list = await checkMailbox(inventedMailbox, 'prepared', (message) => logs.push(message))
  expect(list.items.length).toBeGreaterThan(0)
  expect(list.finder.name).toBe('Prepared answers')
  expect(logs.join('\n')).toContain(`Open questions: ${list.items.length}`)
  expect(logs.join('\n')).not.toContain(list.items[0]?.quote)
})

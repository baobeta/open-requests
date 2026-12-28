import { setTimeout as wait } from 'node:timers/promises'
import { expect, test } from 'vite-plus/test'
import { createTurns } from './turns.ts'

const prepare = () => {
  const takeTurn = createTurns()
  const events: string[] = []
  const work = (person: string, name: string) =>
    takeTurn(person, async () => {
      events.push(`${name} starts`)
      await wait(5)
      events.push(`${name} ends`)
      return name
    })
  return { takeTurn, events, work }
}

test('the work for one person runs one after the other', async () => {
  const { events, work } = prepare()
  expect(await Promise.all([work('mia', 'first'), work('mia', 'second')])).toEqual(['first', 'second'])
  expect(events).toEqual(['first starts', 'first ends', 'second starts', 'second ends'])
})

test('whoever asks after the first work ended still waits for the second', async () => {
  const { events, work } = prepare()
  const first = work('mia', 'first')
  const second = work('mia', 'second')
  await first
  await Promise.all([second, work('mia', 'third')])
  expect(events.slice(2)).toEqual(['second starts', 'second ends', 'third starts', 'third ends'])
})

test('nobody waits for the work of another person', async () => {
  const { events, work } = prepare()
  await Promise.all([work('mia', 'first'), work('tom', 'second')])
  expect(events.slice(0, 2)).toEqual(['first starts', 'second starts'])
})

test('after broken work the next one runs, and the error reaches only the one who asked', async () => {
  const { takeTurn, work } = prepare()
  const broken = takeTurn('mia', () => Promise.reject(new Error('Broken')))
  const next = work('mia', 'second')
  await expect(broken).rejects.toThrow('Broken')
  expect(await next).toBe('second')
})

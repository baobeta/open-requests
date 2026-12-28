import { expect, test } from 'vite-plus/test'
import { readAddressList } from './addressList.ts'

test('reads names in quotation marks, names without them and plain addresses', () => {
  expect(readAddressList('"Roth, Anna" <anna@client.example>, Paul Lind <paul@x.example>, lena@y.example')).toEqual([
    { name: 'Roth, Anna', address: 'anna@client.example' },
    { name: 'Paul Lind', address: 'paul@x.example' },
    { name: 'lena@y.example', address: 'lena@y.example' },
  ])
})

test.each([
  ['an address in brackets without a name', '<anna@client.example>', 'anna@client.example'],
  ['an empty name', '"" <anna@client.example>', 'anna@client.example'],
  ['quotation marks inside the name', '"Anna \\"Ann\\" Roth" <anna@client.example>', 'Anna "Ann" Roth'],
  ['brackets inside the name', '"Roth <Solar>" <anna@client.example>', 'Roth <Solar>'],
  ['a name behind the address', 'anna@client.example (Anna Roth)', 'anna@client.example'],
  ['a group', 'Team: anna@client.example;', 'anna@client.example'],
])('reads %s', (_name, header, name) => {
  expect(readAddressList(header)).toEqual([{ name, address: 'anna@client.example' }])
})

test.each(['', 'undisclosed-recipients:;', 'Anna Roth', '"Roth, Anna'])('finds nobody in "%s"', (header) => {
  expect(readAddressList(header)).toEqual([])
})

test.each(['"\\"', '<', 'a', ',', '@'])('reads a very long header made of %s without delay', (piece) => {
  const start = performance.now()
  readAddressList(piece.repeat(100_000))
  expect(performance.now() - start).toBeLessThan(1000)
})

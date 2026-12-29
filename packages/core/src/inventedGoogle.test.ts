import { expect, test } from 'vite-plus/test'
import { describeTrialGoogle, chooseGoogle, readPlaceOfInventedGoogle } from './inventedGoogle.ts'

test('the real Google is used when no invented one is set', () => {
  expect(chooseGoogle(null)).toEqual({})
})

test('every question goes to the invented Google when one is set', () => {
  const address = 'http://invented-google.localhost:8090'
  const { endpoints, rootUrl } = chooseGoogle(address)
  const everyAddress = [rootUrl, ...Object.values(endpoints ?? {})]
  expect(everyAddress).toHaveLength(5)
  expect(everyAddress.filter((one) => !one?.startsWith(`${address}/`))).toEqual([])
})

const complete = {
  GOOGLE_CLIENT_ID: 'some-id',
  GOOGLE_CLIENT_SECRET: 'some-secret',
  INVENTED_GOOGLE_ADDRESS: 'http://invented-google.localhost:8090',
}

test('the invented Google listens on the port of its address, and only for this computer when nothing else is set', () => {
  const read = {
    outcome: 'read',
    client: { clientId: 'some-id', clientSecret: 'some-secret' },
    place: { listenAddress: '127.0.0.1', port: 8090, publicAddress: 'http://invented-google.localhost:8090' },
  }
  expect(readPlaceOfInventedGoogle(complete)).toEqual(read)
  expect(readPlaceOfInventedGoogle({ ...complete, LISTEN_ADDRESS: '0.0.0.0' })).toEqual({
    ...read,
    place: { ...read.place, listenAddress: '0.0.0.0' },
  })
  expect(readPlaceOfInventedGoogle({ ...complete, INVENTED_GOOGLE_ADDRESS: 'http://localhost' })).toMatchObject({
    place: { port: 80 },
  })
})

test.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'INVENTED_GOOGLE_ADDRESS'])(
  'the invented Google does not start without %s, and repeats no secret',
  (name) => {
    const read = readPlaceOfInventedGoogle({ ...complete, [name]: '' })
    expect(read).toEqual({ outcome: 'failed', reason: expect.stringContaining(name) })
    expect(JSON.stringify(read)).not.toContain('some-secret')
  },
)

test('whoever starts the invented Google reads that it is invented, and how a new email arrives', () => {
  expect(describeTrialGoogle('http://invented-google.localhost:8090/arrivals')).toBe(
    'This Google is invented. To let a new email arrive, open http://invented-google.localhost:8090/arrivals',
  )
})

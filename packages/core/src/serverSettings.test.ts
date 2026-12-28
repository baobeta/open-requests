import { describe, expect, test } from 'vite-plus/test'
import { readServerSettings } from './serverSettings.ts'

const PORT = 4310
const KEY = `${'A'.repeat(42)}E=`
const EARLIER_KEY = `${'B'.repeat(42)}E=`
const SECRET = 'some-secret'

const complete = {
  GOOGLE_CLIENT_ID: 'some-id',
  GOOGLE_CLIENT_SECRET: SECRET,
  TOKEN_KEY: KEY,
  SIGN_IN_ADDRESSES: 'mia@firm.example',
  GMAIL_LABEL: 'Clients',
}

const settings = {
  client: { clientId: 'some-id', clientSecret: SECRET },
  publicAddress: 'http://127.0.0.1:4310',
  tokenKey: KEY,
  tokenKeyBefore: null,
  signInAddresses: ['mia@firm.example'],
  label: 'Clients',
  firmDomain: null,
  checkEveryMinutes: 15,
  aiFinder: null,
}

const failed = (...words: string[]) => ({
  outcome: 'failed',
  reason: expect.stringMatching(new RegExp(words.join('.*'))),
})

const readReason = (change: Record<string, string | undefined>): string => {
  const read = readServerSettings({ ...complete, ...change }, PORT)
  if (read.outcome !== 'failed') throw new Error('These settings were accepted')
  return read.reason
}

test('complete settings are read, and the page is on this computer without a public address', () => {
  expect(readServerSettings(complete, PORT)).toEqual({ outcome: 'read', settings })
})

test('the settings that are not required are read too, without spaces around them', () => {
  const environment = {
    ...complete,
    GOOGLE_CLIENT_ID: ' some-id ',
    PUBLIC_ADDRESS: ' https://requests.firm.example ',
    TOKEN_KEY_BEFORE: ` ${EARLIER_KEY} `,
    SIGN_IN_ADDRESSES: ' Mia@Firm.example , tom@firm.example, ',
    GMAIL_LABEL: ' Clients ',
    FIRM_DOMAIN: ' Firm.example ',
    CHECK_EVERY_MINUTES: ' 60 ',
  }
  expect(readServerSettings(environment, PORT)).toEqual({
    outcome: 'read',
    settings: {
      ...settings,
      publicAddress: 'https://requests.firm.example',
      tokenKeyBefore: EARLIER_KEY,
      signInAddresses: ['mia@firm.example', 'tom@firm.example'],
      firmDomain: 'firm.example',
      checkEveryMinutes: 60,
    },
  })
})

describe('a missing setting', () => {
  test.each(Object.keys(complete))('%s is named, also when it is only spaces', (name) => {
    expect(readServerSettings({ ...complete, [name]: undefined }, PORT)).toEqual(failed(`^${name} is missing`))
    expect(readServerSettings({ ...complete, [name]: '  ' }, PORT)).toEqual(failed(`^${name} is missing`))
  })

  test('is named together with all the others', () => {
    expect(readServerSettings({ GOOGLE_CLIENT_ID: 'some-id' }, PORT)).toEqual(
      failed('^GOOGLE_CLIENT_SECRET, TOKEN_KEY, SIGN_IN_ADDRESSES and GMAIL_LABEL are missing'),
    )
  })

  test('is also a list of addresses with only commas', () => {
    expect(readReason({ SIGN_IN_ADDRESSES: ' , ,' })).toMatch(/^SIGN_IN_ADDRESSES is missing/)
  })
})

describe('the public address', () => {
  test.each([
    ['https://requests.firm.example', 'https://requests.firm.example'],
    ['https://requests.firm.example:8443', 'https://requests.firm.example:8443'],
    ['http://localhost:4310', 'http://localhost:4310'],
    ['http://127.0.0.1:5000', 'http://127.0.0.1:5000'],
    ['https://localhost', 'https://localhost'],
  ])('can be %s', (address, publicAddress) => {
    expect(readServerSettings({ ...complete, PUBLIC_ADDRESS: address }, PORT)).toMatchObject({
      settings: { publicAddress },
    })
  })

  test.each([
    ['HTTPS://Requests.Firm.example', 'https://requests.firm.example'],
    ['https://requests.firm.example:443', 'https://requests.firm.example'],
    ['http://localhost:80', 'http://localhost'],
    ['https://localhost:80', 'https://localhost:80'],
  ])('%s is written in the way a browser writes it', (address, publicAddress) => {
    expect(readServerSettings({ ...complete, PUBLIC_ADDRESS: address }, PORT)).toMatchObject({
      settings: { publicAddress },
    })
  })

  test.each([
    ['with a path', 'https://requests.firm.example/page'],
    ['with a slash at the end', 'https://requests.firm.example/'],
    ['with a question mark', 'https://requests.firm.example?page'],
    ['with a user name', 'https://mia@requests.firm.example'],
    ['with a password', 'https://mia:word@requests.firm.example'],
    ['with http on another host', 'http://requests.firm.example'],
    ['with http on a host that only starts like this computer', 'http://localhost.firm.example'],
    ['with http on a user name that looks like this computer', 'http://localhost@firm.example'],
    ['with http on another number', 'http://127.0.0.2'],
    ['without a scheme', 'requests.firm.example'],
    ['with another scheme', 'ftp://requests.firm.example'],
    ['with an impossible port', 'https://requests.firm.example:70000'],
    ['with an empty port', 'https://requests.firm.example:'],
    ['with two addresses', 'https://a.example https://b.example'],
    ['with an empty part', 'https://requests..example'],
  ])('is refused %s', (_name, address) => {
    expect(readServerSettings({ ...complete, PUBLIC_ADDRESS: address }, PORT)).toEqual(failed('^PUBLIC_ADDRESS'))
  })
})

describe('the keys', () => {
  test.each([
    ['too short', 'c29tZSBrZXk='],
    ['31 bytes long', `${'A'.repeat(41)}E==`],
    ['33 bytes long', 'A'.repeat(44)],
    ['written as hexadecimal numbers', 'ab'.repeat(32)],
    ['written with a character that base64 does not have', `${'A'.repeat(41)}*E=`],
    ['written with a last character that 32 bytes cannot have', `${'A'.repeat(42)}B=`],
  ])('a key that is %s is refused, and the refusal does not repeat it', (_name, key) => {
    expect(readReason({ TOKEN_KEY: key })).toMatch(/^TOKEN_KEY must be 32 random bytes as base64/)
    expect(readReason({ TOKEN_KEY: key })).not.toContain(key)
    expect(readReason({ TOKEN_KEY_BEFORE: key })).toMatch(/^TOKEN_KEY_BEFORE must be 32 random bytes as base64/)
    expect(readReason({ TOKEN_KEY_BEFORE: key })).not.toContain(key)
  })
})

test.each(['mia', 'mia@', '@firm.example', 'Mia Berg <mia@firm.example>', 'mia@firm', 'a@b.example;c@d.example'])(
  'the list of people who may sign in cannot have "%s"',
  (address) => {
    const reason = readReason({ SIGN_IN_ADDRESSES: `tom@firm.example,${address}` })
    expect(reason).toMatch(/^SIGN_IN_ADDRESSES/)
    expect(reason).not.toContain(address)
  },
)

test.each(['Cli"ents', 'Cli\\ents'])('the label cannot be %s', (label) => {
  expect(readReason({ GMAIL_LABEL: label })).toMatch(/^GMAIL_LABEL must not contain/)
})

test.each(['@firm.example', 'mia@firm.example', 'firm', 'https://firm.example', '*.firm.example', 'firm.example.'])(
  'the domain of the firm cannot be "%s"',
  (domain) => {
    expect(readReason({ FIRM_DOMAIN: domain })).toMatch(/^FIRM_DOMAIN/)
  },
)

test.each(['5', '1440'])('the emails can be checked every %s minutes', (minutes) => {
  expect(readServerSettings({ ...complete, CHECK_EVERY_MINUTES: minutes }, PORT)).toMatchObject({
    settings: { checkEveryMinutes: Number(minutes) },
  })
})

test.each(['4', '1441', '0', '-15', '7.5', '1e2', '015', 'often'])(
  'the emails cannot be checked every "%s" minutes',
  (minutes) => {
    expect(readReason({ CHECK_EVERY_MINUTES: minutes })).toMatch(
      /^CHECK_EVERY_MINUTES must be a whole number from 5 to 1440/,
    )
  },
)

test('all wrong settings are named at once, and no value of a secret is repeated', () => {
  const reason = readReason({ TOKEN_KEY: 'short-key', TOKEN_KEY_BEFORE: 'old-key', PUBLIC_ADDRESS: 'http://a.example' })
  expect(reason).toMatch(/PUBLIC_ADDRESS.*TOKEN_KEY.*TOKEN_KEY_BEFORE/)
  for (const value of ['short-key', 'old-key', SECRET]) expect(reason).not.toContain(value)
})

test('a server with a sign-in does not start when the library of Google would print every token', () => {
  const reason = readReason({ GOOGLE_SDK_NODE_LOGGING: 'some-filter' })
  expect(reason).toMatch(/^GOOGLE_SDK_NODE_LOGGING/)
  expect(reason).not.toContain('some-filter')
  expect(readServerSettings({ ...complete, GOOGLE_SDK_NODE_LOGGING: ' ' }, 4310)).toMatchObject({ outcome: 'read' })
})

test('a server with a sign-in does not start when the library of Claude would print the emails', () => {
  const reason = readReason({ ANTHROPIC_LOG: 'debug' })
  expect(reason).toMatch(/^ANTHROPIC_LOG must not be set.*emails/)
  expect(reason).not.toContain('debug')
  expect(readServerSettings({ ...complete, ANTHROPIC_LOG: ' ' }, PORT)).toMatchObject({ outcome: 'read' })
})

describe('the finder for the emails of people', () => {
  const CREDENTIAL = 'invented-credential'
  const withKey = { ...complete, ANTHROPIC_API_KEY: CREDENTIAL }

  const readFinder = (change: Record<string, string>) => {
    const read = readServerSettings({ ...withKey, ...change }, PORT)
    return read.outcome === 'read' ? read.settings.aiFinder : read.reason
  }

  const limits = { AI_LIMIT_PER_PERSON_AND_DAY: '20', AI_LIMIT_PER_DAY: '100' }

  test.each<Record<string, string>>([
    limits,
    { FINDER: 'rules', ...limits },
    { FINDER: 'rules' },
    { FINDER: ' ', AI_LIMIT_PER_PERSON_AND_DAY: ' ', AI_LIMIT_PER_DAY: ' ' },
  ])('stays the free one when no paid one is named: %o', (change) => {
    expect(readFinder(change)).toBeNull()
  })

  test('is a paid one only with both limits in US cents', () => {
    const paid = { FINDER: ' claude-haiku-5-5 ', AI_LIMIT_PER_PERSON_AND_DAY: ' 20 ', AI_LIMIT_PER_DAY: ' 100 ' }
    expect(readFinder(paid)).toMatchObject({
      finder: 'claude-haiku-5-5',
      centsPerPersonAndDay: 20,
      centsPerDay: 100,
      price: { inputCentsPerMillion: 10 },
    })
  })

  test.each<Record<string, string>>([{}, { AI_LIMIT_PER_PERSON_AND_DAY: '20' }, { AI_LIMIT_PER_DAY: '100' }])(
    'is refused when a limit is missing, and never quietly replaced by the free one: %o',
    (change) => {
      expect(readFinder({ FINDER: 'claude-haiku-5-5', ...change })).toMatch(
        /^A Claude model in FINDER costs money, so it needs AI_LIMIT_PER_PERSON_AND_DAY and AI_LIMIT_PER_DAY/,
      )
    },
  )

  test.each(['0', '-1', '1.5', '20 cents', '1001'])('is refused with the limit %s for one person', (limit) => {
    const wrong = { ...limits, AI_LIMIT_PER_PERSON_AND_DAY: limit }
    const words = /^AI_LIMIT_PER_PERSON_AND_DAY must be a whole number of US cents from 1 to 1000$/
    expect(readFinder({ ...wrong, FINDER: 'claude-haiku-5-5' })).toMatch(words)
    expect(readFinder(wrong)).toMatch(words)
  })

  test.each(['0', '1.5', '10001'])('is refused with the limit %s for everybody together', (limit) => {
    const wrong = { ...limits, AI_LIMIT_PER_DAY: limit }
    const words = /^AI_LIMIT_PER_DAY must be a whole number of US cents from 1 to 10000$/
    expect(readFinder({ ...wrong, FINDER: 'claude-haiku-5-5' })).toMatch(words)
    expect(readFinder(wrong)).toMatch(words)
  })

  test('is refused when its price is not known, because then no limit could work', () => {
    const words = /^The price of the model in FINDER is not known.*claude-haiku-5-5/
    expect(readFinder({ FINDER: 'claude-invented', ...limits })).toMatch(words)
    expect(readFinder({ FINDER: 'claude-invented' })).toMatch(words)
  })

  test('is the free one when the command asks for the word rules, whatever the settings say', () => {
    const paid = { ...withKey, FINDER: 'claude-haiku-5-5', ...limits }
    const chosen = { outcome: 'read', settings: { aiFinder: { finder: 'claude-haiku-5-5' } } }
    expect(readServerSettings(paid, PORT, 'rules')).toMatchObject({ outcome: 'read', settings: { aiFinder: null } })
    expect(readServerSettings(paid, PORT, undefined)).toMatchObject(chosen)
  })

  test('is refused without a key for Claude, because then no conversation could be checked', () => {
    const paid = { ...complete, FINDER: 'claude-haiku-5-5', ...limits }
    const missing = failed('^A Claude model in FINDER needs ANTHROPIC_API_KEY')
    expect(readServerSettings(paid, PORT)).toEqual(missing)
    expect(readServerSettings({ ...paid, ANTHROPIC_API_KEY: ' ', ANTHROPIC_AUTH_TOKEN: '' }, PORT)).toEqual(missing)
    expect(readServerSettings({ ...paid, ANTHROPIC_AUTH_TOKEN: CREDENTIAL }, PORT)).toMatchObject({ outcome: 'read' })
    expect(readServerSettings(paid, PORT, 'rules')).toMatchObject({ outcome: 'read', settings: { aiFinder: null } })
  })

  test('is read without repeating the key anywhere', () => {
    const paid = { ...withKey, FINDER: 'claude-haiku-5-5' }
    expect(JSON.stringify(readServerSettings({ ...paid, ...limits }, PORT))).not.toContain(CREDENTIAL)
    expect(JSON.stringify(readServerSettings(paid, PORT))).not.toContain(CREDENTIAL)
  })

  test.each(['prepared', 'ruels'])('is refused when it is not one for real emails: %s', (finder) => {
    expect(readFinder({ FINDER: finder })).toMatch(/^FINDER must be rules or the name of a Claude model/)
  })
})

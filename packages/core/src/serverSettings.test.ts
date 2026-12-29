import { describe, expect, test } from 'vite-plus/test'
import type { SecretFiles } from './secretFiles.ts'
import { readServerSettings, readWorkerSettings } from './serverSettings.ts'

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
  listenAddress: '127.0.0.1',
  tokenKey: KEY,
  tokenKeyBefore: null,
  signInAddresses: ['mia@firm.example'],
  label: 'Clients',
  firmDomain: null,
  checkEveryMinutes: 15,
  keepEmailsDays: 90,
  trustedProxies: [],
  aiFinder: null,
  inventedGoogle: null,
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
    KEEP_EMAILS_DAYS: ' 120 ',
    TRUSTED_PROXY: ' 10.0.0.7 , loopback ',
    LISTEN_ADDRESS: ' 0.0.0.0 ',
  }
  expect(readServerSettings(environment, PORT)).toEqual({
    outcome: 'read',
    settings: {
      ...settings,
      publicAddress: 'https://requests.firm.example',
      listenAddress: '0.0.0.0',
      tokenKeyBefore: EARLIER_KEY,
      signInAddresses: ['mia@firm.example', 'tom@firm.example'],
      firmDomain: 'firm.example',
      checkEveryMinutes: 60,
      keepEmailsDays: 120,
      trustedProxies: ['10.0.0.7', 'loopback'],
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

describe('the address on which the page listens', () => {
  test.each(['0.0.0.0', '::', '::1', '10.0.0.7'])('can be %s', (address) => {
    expect(readServerSettings({ ...complete, LISTEN_ADDRESS: address }, PORT)).toMatchObject({
      settings: { listenAddress: address },
    })
  })

  test.each(['everywhere', 'localhost', '*', '0.0.0.0:4310', '10.0.0.0/8', '256.0.0.1'])(
    'cannot be "%s"',
    (address) => {
      const reason = readReason({ LISTEN_ADDRESS: address })
      expect(reason).toMatch(/^LISTEN_ADDRESS must be one IP address.*0\.0\.0\.0/)
    },
  )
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

test.each(['31', '3650'])('emails can be kept for %s days', (days) => {
  expect(readServerSettings({ ...complete, KEEP_EMAILS_DAYS: days }, PORT)).toMatchObject({
    settings: { keepEmailsDays: Number(days) },
  })
})

test.each(['30', '3651', '0', '-90', '90.5', 'forever'])(
  'emails cannot be kept for "%s" days, because the last 30 days are fetched again and again',
  (days) => {
    expect(readReason({ KEEP_EMAILS_DAYS: days })).toMatch(/^KEEP_EMAILS_DAYS must be a whole number from 31 to 3650/)
  },
)

describe('the proxy that may tell the address of a visitor', () => {
  test.each([
    '127.0.0.1',
    '::1',
    '10.1.0.0/16',
    '10.0.0.0/8',
    'fd00:1234::/32',
    '2001:db8:1::/48',
    '::ffff:10.0.0.0/104',
    '::ffff:a00:0/112',
    'loopback',
    'uniquelocal',
    'linklocal',
  ])('can be %s', (proxy) => {
    expect(readServerSettings({ ...complete, TRUSTED_PROXY: proxy }, PORT)).toMatchObject({
      settings: { trustedProxies: [proxy] },
    })
  })

  test.each([
    'true',
    '1',
    '*',
    '0.0.0.0/0',
    '::/0',
    '10.0.0.0/7',
    'proxy.example',
    '10.0.0.256',
    '10.0.0.1,all',
    '2000::/8',
    '2001::/31',
    '::ffff:0:0/96',
    '::ffff:0.0.0.0/96',
    '::ffff:10.0.0.0/103',
    '0:0:0:0:0:FFFF:0:0/97',
    '::/32',
    '::fffe:0:0/95',
    '::1/80',
  ])('cannot be "%s", because then anybody could choose their address', (proxy) => {
    expect(readReason({ TRUSTED_PROXY: proxy })).toMatch(/^TRUSTED_PROXY must be/)
  })
})

describe('secrets in files', () => {
  const PATH = '/run/secrets/marked-path'
  const CREDENTIAL = 'invented-credential'
  const DATABASE_URL = 'postgres://some-user:some-password@127.0.0.1:5432/requests'
  const read = (text: string) => ({ outcome: 'read', text }) as const
  const inFiles = {
    ...complete,
    GOOGLE_CLIENT_SECRET: undefined,
    TOKEN_KEY: undefined,
    GOOGLE_CLIENT_SECRET_FILE: PATH,
    TOKEN_KEY_FILE: PATH,
    TOKEN_KEY_BEFORE_FILE: PATH,
    ANTHROPIC_API_KEY_FILE: PATH,
    DATABASE_URL_FILE: PATH,
    FINDER: 'claude-haiku-5-5',
    AI_LIMIT_PER_PERSON_AND_DAY: '20',
    AI_LIMIT_PER_DAY: '100',
  }
  const files: SecretFiles = {
    GOOGLE_CLIENT_SECRET: read(`${SECRET}\n`),
    TOKEN_KEY: read(`${KEY}\n`),
    TOKEN_KEY_BEFORE: read(EARLIER_KEY),
    ANTHROPIC_API_KEY: read(CREDENTIAL),
    DATABASE_URL: read(DATABASE_URL),
  }

  test('are used like secrets in the settings', () => {
    expect(readServerSettings(inFiles, PORT, { secretFiles: files })).toMatchObject({
      outcome: 'read',
      settings: {
        client: { clientId: 'some-id', clientSecret: SECRET },
        tokenKey: KEY,
        tokenKeyBefore: EARLIER_KEY,
        aiFinder: { finder: 'claude-haiku-5-5' },
      },
    })
  })

  test('are refused together with every other problem, once each and without a value or a path', () => {
    const wrong = { ...files, TOKEN_KEY: read('short-key'), GOOGLE_CLIENT_SECRET: read(''), DATABASE_URL: undefined }
    const answer = readServerSettings({ ...inFiles, GMAIL_LABEL: '' }, PORT, {
      secretFiles: { ...wrong, ANTHROPIC_API_KEY: { outcome: 'failed', reason: 'ENOENT' } },
    })
    if (answer.outcome !== 'failed') throw new Error('These settings were accepted')
    expect(answer.reason.split('. ')).toEqual([
      'GMAIL_LABEL is missing',
      'Put the settings into the .env file, as the README explains',
      'TOKEN_KEY must be 32 random bytes as base64',
      'Make one with: openssl rand -base64 32',
      'The file in DATABASE_URL_FILE cannot be read (not opened)',
      'The file in GOOGLE_CLIENT_SECRET_FILE is empty',
      'The file in ANTHROPIC_API_KEY_FILE cannot be read (ENOENT)',
    ])
    expect(answer.reason).not.toMatch(/short-key|marked-path/)
  })

  test('are refused beside the same secret in the settings', () => {
    expect(readServerSettings({ ...inFiles, TOKEN_KEY: EARLIER_KEY }, PORT, { secretFiles: files })).toEqual(
      failed('^Only one of TOKEN_KEY and TOKEN_KEY_FILE can be set'),
    )
  })

  test('name a wrong address of the database without its password', () => {
    const secretFiles = { ...files, DATABASE_URL: read('postgres://mia:some-password@db.example/requests') }
    const answer = readServerSettings(inFiles, PORT, { secretFiles })
    expect(answer).toEqual(failed('^DATABASE_URL must contain sslmode=verify-full'))
    expect(JSON.stringify(answer)).not.toMatch(/some-password|db\.example/)
  })
})

describe('the invented Google', () => {
  const readWith = (change: Record<string, string>) => readServerSettings({ ...complete, ...change }, PORT)

  test.each([
    'http://invented-google.localhost:8090',
    'http://localhost:8090',
    'http://127.0.0.1:8090',
    'http://a.b.localhost',
  ])('can be at %s, for the page and for the worker', (address) => {
    const change = { INVENTED_GOOGLE_ADDRESS: ` ${address} ` }
    expect(readWith(change)).toEqual({ outcome: 'read', settings: { ...settings, inventedGoogle: address } })
    expect(readWorkerSettings({ ...complete, ...change, DATABASE_URL: 'postgres://localhost/requests' })).toMatchObject(
      {
        outcome: 'read',
        settings: { inventedGoogle: address },
      },
    )
  })

  test.each([
    'http://google.example',
    'https://invented-google.localhost',
    'http://localhost.example:8090',
    'http://127.0.0.1.example',
    'http://localhost:8090/path',
    'http://mia@localhost:8090',
    'http://some-host@127.0.0.1',
    'http://10.0.0.7:8090',
    'http://.localhost',
  ])('cannot be at %s, because codes and tokens would leave this computer', (address) => {
    expect(readWith({ INVENTED_GOOGLE_ADDRESS: address })).toEqual(failed('INVENTED_GOOGLE_ADDRESS must be'))
    expect(
      readWorkerSettings({
        ...complete,
        INVENTED_GOOGLE_ADDRESS: address,
        DATABASE_URL: 'postgres://localhost/requests',
      }),
    ).toEqual(failed('INVENTED_GOOGLE_ADDRESS must be'))
  })

  test('is refused for a page that other computers can open, because anybody could sign in as anybody', () => {
    const invented = { INVENTED_GOOGLE_ADDRESS: 'http://localhost:8090' }
    expect(readWith({ ...invented, PUBLIC_ADDRESS: 'https://requests.example' })).toEqual(
      failed('INVENTED_GOOGLE_ADDRESS', 'only', 'on this computer'),
    )
    expect(readWith({ ...invented, PUBLIC_ADDRESS: 'https://localhost:8443' })).toMatchObject({ outcome: 'read' })
  })
})

describe('the page in a container', () => {
  const readInContainer = (address: string | undefined) =>
    readServerSettings({ ...complete, DATABASE_URL: address }, PORT, { needsServer: true })

  test.each([undefined, '', 'file:///data/database'])(
    'does not start with the database %s, because the emails would be lost with the container',
    (address) => {
      expect(readInContainer(address)).toEqual(failed('needs a Postgres server in DATABASE_URL'))
    },
  )

  test('starts with a Postgres server', () => {
    expect(readInContainer('postgres://localhost/requests')).toEqual({ outcome: 'read', settings })
  })
})

describe('the worker', () => {
  const DATABASE_URL = 'postgres://some-user:some-password@127.0.0.1:5432/requests'
  const {
    publicAddress: _address,
    listenAddress: _listen,
    firmDomain: _domain,
    aiFinder: _finder,
    trustedProxies: _proxies,
    ...own
  } = settings

  test('reads only the settings that it uses', () => {
    const environment = {
      ...complete,
      DATABASE_URL,
      PUBLIC_ADDRESS: 'wrong',
      FINDER: 'wrong',
      TRUSTED_PROXY: 'wrong',
      LISTEN_ADDRESS: 'wrong',
    }
    expect(readWorkerSettings(environment)).toEqual({ outcome: 'read', settings: own })
  })

  test('names every problem at once, also the missing Postgres server', () => {
    const read = readWorkerSettings({ ...complete, GMAIL_LABEL: '', TOKEN_KEY: 'short-key', KEEP_EMAILS_DAYS: '1' })
    expect(read).toEqual(
      failed('^GMAIL_LABEL is missing', 'TOKEN_KEY must', 'KEEP_EMAILS_DAYS must', 'needs a Postgres server'),
    )
    expect(JSON.stringify(read)).not.toContain('short-key')
  })

  test('says what is wrong with the address of the database, without its password', () => {
    const read = readWorkerSettings({ ...complete, DATABASE_URL: 'postgres://mia:some-password@db.example/requests' })
    expect(read).toEqual(failed('^DATABASE_URL must contain sslmode=verify-full'))
    expect(JSON.stringify(read)).not.toMatch(/some-password|db\.example/)
  })

  test('takes secrets from files too, and names a problem of a file only once', () => {
    const environment = { ...complete, TOKEN_KEY: '', TOKEN_KEY_FILE: '/key', DATABASE_URL_FILE: '/address' }
    const TOKEN_KEY = { outcome: 'read', text: KEY } as const
    expect(
      readWorkerSettings(environment, { TOKEN_KEY, DATABASE_URL: { outcome: 'read', text: DATABASE_URL } }),
    ).toEqual({ outcome: 'read', settings: own })
    expect(readWorkerSettings(environment, { TOKEN_KEY })).toEqual({
      outcome: 'failed',
      reason: 'The file in DATABASE_URL_FILE cannot be read (not opened)',
    })
  })

  test('is not stopped by a file that only the page uses', () => {
    const environment = { ...complete, DATABASE_URL, ANTHROPIC_API_KEY_FILE: '/key' }
    expect(readWorkerSettings(environment)).toEqual({ outcome: 'read', settings: own })
  })
})

test('all wrong settings are named at once, and no value of a secret is repeated', () => {
  const reason = readReason({ TOKEN_KEY: 'short-key', TOKEN_KEY_BEFORE: 'old-key', PUBLIC_ADDRESS: 'http://a.example' })
  expect(reason).toMatch(/PUBLIC_ADDRESS.*TOKEN_KEY.*TOKEN_KEY_BEFORE/)
  for (const value of ['short-key', 'old-key', SECRET]) expect(reason).not.toContain(value)
})

test('missing and wrong settings are named together, so one start is enough to see them all', () => {
  const reason = readReason({
    GMAIL_LABEL: '',
    TOKEN_KEY: 'short-key',
    CHECK_EVERY_MINUTES: '4',
    KEEP_EMAILS_DAYS: '1',
    TRUSTED_PROXY: 'everybody',
    FINDER: 'ruels',
    DATABASE_URL: 'mysql://mia:some-password@db.example',
  })
  for (const name of [
    'GMAIL_LABEL is missing',
    'TOKEN_KEY must be',
    'CHECK_EVERY_MINUTES must be',
    'KEEP_EMAILS_DAYS must be',
    'TRUSTED_PROXY must be',
    'FINDER must be',
    'DATABASE_URL must start',
  ])
    expect(reason).toContain(name)
  for (const value of ['short-key', 'everybody', 'ruels', 'some-password', 'mia', 'db.example'])
    expect(reason).not.toContain(value)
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
    expect(readServerSettings(paid, PORT, { wishedFinder: 'rules' })).toMatchObject({
      outcome: 'read',
      settings: { aiFinder: null },
    })
    expect(readServerSettings(paid, PORT, { wishedFinder: undefined })).toMatchObject(chosen)
  })

  test.each<[string, Record<string, string>]>([
    ['no limits and no key', { FINDER: 'claude-haiku-5-5' }],
    ['a wrong limit', { FINDER: 'claude-haiku-5-5', AI_LIMIT_PER_DAY: 'much' }],
    ['an unknown model', { FINDER: 'claude-invented' }],
  ])('needs nothing where Claude is never called, in the page and in the worker alike: %s', (_name, change) => {
    const environment = { ...complete, DATABASE_URL: 'postgres://user:word@127.0.0.1:5432/requests', ...change }
    expect(readServerSettings(environment, PORT)).toMatchObject({ outcome: 'failed' })
    expect(readWorkerSettings(environment)).toMatchObject({ outcome: 'read' })
    expect(readServerSettings(environment, PORT, { wishedFinder: 'rules' })).toMatchObject({
      outcome: 'read',
      settings: { aiFinder: null },
    })
  })

  test('is refused without a key for Claude, because then no conversation could be checked', () => {
    const paid = { ...complete, FINDER: 'claude-haiku-5-5', ...limits }
    const missing = failed('^A Claude model in FINDER needs ANTHROPIC_API_KEY')
    expect(readServerSettings(paid, PORT)).toEqual(missing)
    expect(readServerSettings({ ...paid, ANTHROPIC_API_KEY: ' ', ANTHROPIC_AUTH_TOKEN: '' }, PORT)).toEqual(missing)
    expect(readServerSettings({ ...paid, ANTHROPIC_AUTH_TOKEN: CREDENTIAL }, PORT)).toMatchObject({ outcome: 'read' })
    expect(readServerSettings(paid, PORT, { wishedFinder: 'rules' })).toMatchObject({
      outcome: 'read',
      settings: { aiFinder: null },
    })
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

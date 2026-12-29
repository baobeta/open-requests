import { describe, expect, test } from 'vite-plus/test'
import { HEALTH_PATH, READY_PATH } from './health.ts'
import {
  ACCOUNT_PATH,
  buildSecurityHeaders,
  chooseLimit,
  chooseRefusal,
  describeFailedAnswer,
  describeStartFailure,
  DRAFTS_PATH,
  FETCH_PATH,
  LIST_PATH,
  MARKS_PATH,
  MOST_REQUESTS_PER_MINUTE,
  needsSession,
  readPort,
  refuseExpectation,
  refuseFailedAnswer,
  refuseFailure,
  refuseOtherPerson,
  SECURITY_HEADERS,
  SESSION_PATH,
  SIGN_IN_ANSWER_PATH,
  SIGN_IN_PATH,
  SIGN_OUT_PATH,
  writeBrokenRequestAnswer,
} from './localServer.ts'

const askLocally = {
  method: 'GET',
  path: LIST_PATH,
  host: '127.0.0.1:4310',
  origin: undefined,
  fetchSite: undefined,
  contentType: undefined,
}
const changeMark = {
  ...askLocally,
  method: 'PUT',
  path: MARKS_PATH,
  origin: 'http://127.0.0.1:4310',
  contentType: 'application/json',
}

test.each(['127.0.0.1:4310', 'localhost:4310', 'LOCALHOST', '127.0.0.1'])('answers this computer at %s', (host) => {
  expect(chooseRefusal({ ...askLocally, host })).toBeNull()
})

test.each(['firm.example', 'localhost.firm.example:4310', '127.0.0.1.firm.example', '', undefined])(
  'refuses a request for the host %s',
  (host) => {
    expect(chooseRefusal({ ...askLocally, host })).toMatchObject({ status: 403 })
  },
)

test('only lets a browser read', () => {
  expect(chooseRefusal({ ...askLocally, method: 'HEAD' })).toBeNull()
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'])
    expect(chooseRefusal({ ...askLocally, method })).toMatchObject({ status: 405 })
})

test.each(['PUT', 'DELETE'])('lets the page itself change a mark with %s', (method) => {
  expect(chooseRefusal({ ...changeMark, method })).toBeNull()
  expect(chooseRefusal({ ...changeMark, method, contentType: 'application/json; charset=utf-8' })).toBeNull()
})

test('nothing else can be changed', () => {
  expect(chooseRefusal({ ...changeMark, method: 'POST' })).toMatchObject({ status: 405 })
  for (const path of ['/', LIST_PATH, `${MARKS_PATH}/some-question`, `${MARKS_PATH}-other`])
    expect(chooseRefusal({ ...changeMark, path })).toMatchObject({ status: 405 })
})

test.each([
  'https://firm.example',
  'http://localhost:4310',
  'http://127.0.0.1:4311',
  'https://127.0.0.1:4310',
  'null',
  undefined,
])('another page cannot change a mark: %s', (origin) => {
  expect(chooseRefusal({ ...changeMark, origin })).toEqual({
    status: 403,
    text: 'Only the page itself can change a mark',
  })
})

test('a page on another address cannot change a mark by pretending to be this computer', () => {
  const pretended = { ...changeMark, host: 'firm.example', origin: 'http://firm.example' }
  expect(chooseRefusal(pretended)).toMatchObject({ status: 403 })
})

test.each([undefined, 'text/plain', 'application/x-www-form-urlencoded', 'application/jsonp'])(
  'refuses a change that is sent as %s',
  (contentType) => {
    expect(chooseRefusal({ ...changeMark, contentType })).toEqual({
      status: 415,
      text: 'A change must be sent as JSON',
    })
  },
)

test.each([HEALTH_PATH, READY_PATH])(
  'everybody may ask %s without a session, under any name of the computer, but not change it',
  (path) => {
    const probe = { ...askLocally, path, host: '10.0.0.7:4310', fetchSite: undefined, origin: undefined }
    const signIn = { publicAddress: 'https://requests.firm.example', hasSession: false }
    for (const state of [null, signIn]) {
      expect(chooseRefusal(probe, state)).toBeNull()
      expect(chooseRefusal({ ...probe, method: 'HEAD', host: undefined }, state)).toBeNull()
      expect(chooseRefusal({ ...probe, method: 'POST' }, state)).not.toBeNull()
      expect(chooseRefusal({ ...probe, path: `${path}/other` }, state)).toMatchObject({ status: 403 })
    }
  },
)

describe('a limit for each address', () => {
  test.each([
    ['a sign-in', 'GET', SIGN_IN_PATH, 'sign-in'],
    ['the way back from Google', 'GET', `${SIGN_IN_ANSWER_PATH}?code=some-code`, 'sign-in'],
    ['a mark', 'PUT', MARKS_PATH, 'change'],
    ['a deletion', 'DELETE', ACCOUNT_PATH, 'change'],
    ['a new check', 'POST', FETCH_PATH, 'change'],
    ['a question to the database about its health', 'GET', READY_PATH, 'health'],
    ['the page', 'GET', '/', null],
    ['the list', 'GET', LIST_PATH, null],
    ['a question whether the page runs', 'GET', HEALTH_PATH, null],
  ])('%s', (_name, method, path, limit) => {
    const visitor = { answersStartedSignIn: true, hasSessionCookie: false, wasSessionJustKnown: false }
    expect(chooseLimit({ method, path, route: path.split('?')[0], ...visitor })).toBe(limit)
  })

  test('goes by the route that answers, and not by how the address was written', () => {
    const visitor = { answersStartedSignIn: false, hasSessionCookie: true, wasSessionJustKnown: true }
    const facts = { method: 'GET', ...visitor }
    for (const path of ['/api/sign%2Din', `http://127.0.0.1:4310${SIGN_IN_PATH}`])
      expect(chooseLimit({ ...facts, path, route: SIGN_IN_PATH })).toBe('sign-in')
  })

  test.each([
    ['the list', LIST_PATH, LIST_PATH, 'unknown-session'],
    ['the question who is signed in', SESSION_PATH, SESSION_PATH, 'unknown-session'],
    ['an address that does not exist', '/api/unknown', undefined, 'unknown-session'],
    ['the page', '/', '/*', null],
  ])('counts a cookie of a session at %s, because the database must look for it', (_name, path, route, limit) => {
    const request = { method: 'GET', path, route, answersStartedSignIn: false, wasSessionJustKnown: false }
    expect(chooseLimit({ ...request, hasSessionCookie: true })).toBe(limit)
    expect(chooseLimit({ ...request, hasSessionCookie: false })).toBeNull()
    expect(chooseLimit({ ...request, hasSessionCookie: true, wasSessionJustKnown: true })).toBeNull()
  })

  test('for changes also counts for a session that was just known', () => {
    const visitor = { answersStartedSignIn: false, hasSessionCookie: true, wasSessionJustKnown: true }
    expect(chooseLimit({ method: 'PUT', path: MARKS_PATH, route: MARKS_PATH, ...visitor })).toBe('change')
  })

  test('does not count an answer that belongs to no sign-in, because a page of somebody else can cause it', () => {
    const visitor = { answersStartedSignIn: false, hasSessionCookie: false, wasSessionJustKnown: false }
    const answer = { method: 'GET', path: SIGN_IN_ANSWER_PATH, ...visitor }
    expect(chooseLimit({ ...answer, route: SIGN_IN_ANSWER_PATH })).toBeNull()
    expect(chooseLimit({ ...answer, route: SIGN_IN_PATH })).toBe('sign-in')
  })

  test('lets a whole office behind one address work', () => {
    expect(MOST_REQUESTS_PER_MINUTE['sign-in']).toBeGreaterThanOrEqual(60)
    expect(MOST_REQUESTS_PER_MINUTE.change).toBeGreaterThanOrEqual(300)
  })
})

test('only a page with its own https address asks browsers to stay with https', () => {
  const HEADER = 'Strict-Transport-Security'
  expect(buildSecurityHeaders('https://requests.firm.example')).toEqual({
    ...SECURITY_HEADERS,
    [HEADER]: 'max-age=31536000',
  })
  for (const address of [
    null,
    'http://127.0.0.1:4310',
    'https://localhost',
    'https://localhost:8443',
    'https://127.0.0.1',
  ])
    expect(buildSecurityHeaders(address)).toEqual(SECURITY_HEADERS)
})

describe('a page that needs a sign-in', () => {
  const HOST = 'requests.firm.example'
  const PUBLIC_ADDRESS = `https://${HOST}`
  const signedIn = { publicAddress: PUBLIC_ADDRESS, hasSession: true }
  const signedOut = { ...signedIn, hasSession: false }
  const ask = { ...askLocally, host: HOST }
  const change = { ...changeMark, host: HOST, origin: PUBLIC_ADDRESS, fetchSite: 'same-origin' }
  const CHANGES = [
    ['PUT', MARKS_PATH],
    ['DELETE', MARKS_PATH],
    ['POST', SIGN_OUT_PATH],
    ['POST', FETCH_PATH],
    ['DELETE', ACCOUNT_PATH],
  ] as const

  test('answers at its public address, with any capitals', () => {
    expect(chooseRefusal(ask, signedIn)).toBeNull()
    expect(chooseRefusal({ ...ask, host: 'Requests.Firm.example' }, signedIn)).toBeNull()
    const onThisComputer = { publicAddress: 'http://localhost:4310', hasSession: true }
    expect(chooseRefusal({ ...ask, host: 'localhost:4310' }, onThisComputer)).toBeNull()
  })

  test.each([
    '127.0.0.1:4310',
    'localhost:4310',
    `${HOST}:4310`,
    `www.${HOST}`,
    `${HOST}.other.example`,
    '',
    undefined,
  ])('refuses a request for the host %s', (host) => {
    expect(chooseRefusal({ ...ask, host }, signedIn)).toMatchObject({ status: 403 })
  })

  test.each(CHANGES)('lets the page itself send %s %s', (method, path) => {
    expect(chooseRefusal({ ...change, method, path }, signedIn)).toBeNull()
  })

  test.each([
    ['POST', MARKS_PATH],
    ['PUT', SIGN_OUT_PATH],
    ['DELETE', FETCH_PATH],
    ['POST', ACCOUNT_PATH],
    ['POST', SIGN_IN_PATH],
    ['POST', SIGN_IN_ANSWER_PATH],
    ['PUT', LIST_PATH],
    ['DELETE', '/'],
    ['OPTIONS', MARKS_PATH],
    ['PATCH', MARKS_PATH],
  ])('accepts no %s for %s', (method, path) => {
    expect(chooseRefusal({ ...change, method, path }, signedIn)).toMatchObject({ status: 405 })
  })

  describe.each(CHANGES)('%s %s', (method, path) => {
    const wanted = { ...change, method, path }

    test.each(['cross-site', 'same-site', 'none', ''])('is refused from a page that is %s', (fetchSite) => {
      expect(chooseRefusal({ ...wanted, fetchSite }, signedIn)).toMatchObject({ status: 403 })
    })

    test('passes from an old browser that sends only the right origin', () => {
      expect(chooseRefusal({ ...wanted, fetchSite: undefined }, signedIn)).toBeNull()
    })

    test('is refused without both headers', () => {
      expect(chooseRefusal({ ...wanted, fetchSite: undefined, origin: undefined }, signedIn)).toMatchObject({
        status: 403,
      })
    })

    test.each([
      'null',
      undefined,
      `http://${HOST}`,
      `${PUBLIC_ADDRESS}:4310`,
      `${PUBLIC_ADDRESS}/`,
      'https://evil.example',
    ])('is refused with the origin %s, whatever the other header says', (origin) => {
      expect(chooseRefusal({ ...wanted, origin }, signedIn)).toMatchObject({ status: 403 })
      expect(chooseRefusal({ ...wanted, origin, fetchSite: undefined }, signedIn)).toMatchObject({ status: 403 })
    })

    test.each([undefined, 'text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data'])(
      'is refused as %s',
      (contentType) => {
        expect(chooseRefusal({ ...wanted, contentType }, signedIn)).toMatchObject({ status: 415 })
      },
    )

    test('needs a session', () => {
      expect(chooseRefusal(wanted, signedOut)).toEqual({ status: 401, text: 'Sign in first' })
    })
  })

  test.each([LIST_PATH, DRAFTS_PATH, MARKS_PATH, `${LIST_PATH}?a=b`, '/api', '/api/', '/api/something-new'])(
    'needs a session for %s',
    (path) => {
      expect(chooseRefusal({ ...ask, path }, signedOut)).toEqual({ status: 401, text: 'Sign in first' })
      expect(chooseRefusal({ ...ask, path, method: 'HEAD' }, signedOut)).toMatchObject({ status: 401 })
      expect(chooseRefusal({ ...ask, path }, signedIn)).toBeNull()
    },
  )

  test.each([
    '/%61pi/list',
    '/api%2Flist',
    '//api/list',
    '/./api/list',
    '/assets/../api/list',
    `http://${HOST}/api/list`,
    'api/list',
    `${SESSION_PATH}/../list`,
    `${SIGN_IN_PATH}/other`,
    '',
  ])('an address that is written in an unusual way needs a session too: "%s"', (path) => {
    expect(chooseRefusal({ ...ask, path }, signedOut)).toMatchObject({ status: 401 })
  })

  test.each([
    '/',
    '/?sign-in=too-late',
    '/index.html',
    '/assets/index-a1_B2.js',
    '/apis.html',
    SESSION_PATH,
    SIGN_IN_PATH,
    `${SIGN_IN_ANSWER_PATH}?state=some-state&code=4%2F0A`,
  ])('shows %s to somebody who is not signed in', (path) => {
    expect(chooseRefusal({ ...ask, path }, signedOut)).toBeNull()
  })

  describe.each(['cross-site', 'same-site'])('for a page of somebody else that is %s', (fetchSite) => {
    test.each([SIGN_IN_PATH, `${SIGN_IN_PATH}?a=b`, '/api/sign%2Din', SESSION_PATH, LIST_PATH, MARKS_PATH])(
      'does not start or answer %s',
      (path) => {
        expect(chooseRefusal({ ...ask, path, fetchSite }, signedIn)).toMatchObject({ status: 403 })
        expect(chooseRefusal({ ...ask, path, fetchSite, method: 'HEAD' }, signedIn)).toMatchObject({ status: 403 })
      },
    )

    test('still accepts the answer of Google, and shows the page after a link', () => {
      for (const path of ['/', '/?sign-in=too-late', '/assets/index-a1_B2.js', `${SIGN_IN_ANSWER_PATH}?state=a&code=b`])
        expect(chooseRefusal({ ...ask, path, fetchSite }, signedOut)).toBeNull()
    })
  })

  test.each(['same-origin', 'none', undefined])('starts a sign-in when the browser says %s', (fetchSite) => {
    expect(chooseRefusal({ ...ask, path: SIGN_IN_PATH, fetchSite }, signedOut)).toBeNull()
  })
})

describe('a request of a window that shows another person than the one who is signed in now', () => {
  test.each(['PUT', 'POST', 'DELETE'])('is refused when it changes something with %s', (method) => {
    expect(refuseOtherPerson(method, 'id-of-mia', 'id-of-tom')).toMatchObject({ status: 409 })
    expect(refuseOtherPerson(method, undefined, 'id-of-tom')).toMatchObject({ status: 409 })
    expect(refuseOtherPerson(method, '', 'id-of-tom')).toMatchObject({ status: 409 })
    expect(refuseOtherPerson(method, 'id-of-tom', 'id-of-tom')).toBeNull()
  })

  test.each(['GET', 'HEAD'])('is refused when it reads with %s, but reading needs no person', (method) => {
    expect(refuseOtherPerson(method, 'id-of-mia', 'id-of-tom')).toMatchObject({ status: 409 })
    expect(refuseOtherPerson(method, undefined, 'id-of-tom')).toBeNull()
    expect(refuseOtherPerson(method, 'id-of-tom', 'id-of-tom')).toBeNull()
  })

  test('is not told whose window it should be', () => {
    expect(JSON.stringify(refuseOtherPerson('PUT', 'id-of-mia', 'id-of-tom'))).not.toMatch(/id-of/)
  })
})

test('without a sign-in the page does not look at the header that says where a request comes from', () => {
  for (const fetchSite of ['cross-site', 'same-origin', undefined])
    expect(chooseRefusal({ ...changeMark, fetchSite })).toBeNull()
})

test('emails that are missing in the database have their own answer, because the person can fetch them again', () => {
  expect(refuseFailure({ outcome: 'failed', reason: 'The disk is full' })).toEqual({
    status: 500,
    text: 'This tool could not answer. Try again, or tell the person who runs it',
  })
  expect(refuseFailure({ outcome: 'failed', reason: 'Fetch again', mustFetchAgain: true })).toEqual({
    status: 410,
    text: 'Fetch again',
  })
})

test('says when a change is too large', () => {
  expect(refuseFailedAnswer(413)).toEqual({ status: 413, text: 'This change is too large' })
})

test('says nothing about the inside when an answer fails', () => {
  expect(refuseFailedAnswer(403)).toEqual({ status: 404, text: 'Not found' })
  expect(refuseFailedAnswer(undefined)).toEqual({
    status: 500,
    text: 'This tool could not answer. Try again, or tell the person who runs it',
  })
})

test('tells the terminal which address failed and why', () => {
  expect(describeFailedAnswer('/api/list', 'EACCES')).toBe('/api/list could not be answered (EACCES)')
})

test('a broken request also gets the security headers', () => {
  const [head = '', text = ''] = writeBrokenRequestAnswer().split('\r\n\r\n')
  expect(head).toMatch(/^HTTP\/1\.1 400 Bad Request\r\n/)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(head).toContain(`${name}: ${value}`)
  expect(head).toContain(`Content-Length: ${text.length}`)
})

test.each([
  ['4310', 4310],
  ['0', null],
  ['70000', null],
  ['12.5', null],
  ['web', null],
  ['', null],
])('reads the port "%s"', (text, port) => {
  expect(readPort(text)).toBe(port)
})

test('says clearly that the port is busy and what to do', () => {
  expect(describeStartFailure('EADDRINUSE', 4310)).toBe(
    'Port 4310 is already in use. Stop the other program, or choose another port: vp run start --port 4311',
  )
  expect(describeStartFailure('EADDRINUSE', 4320, false)).toBe(
    'Port 4320 is already in use, and this command has no other port. Stop the other program, then try again',
  )
  expect(describeStartFailure('EACCES', 80)).toBe('The page could not start on port 80 (EACCES)')
})

describe('a request that expects something special', () => {
  const asked = askLocally

  test('is refused at the address of a page with a sign-in, whether somebody is signed in or not', () => {
    const request = { ...asked, host: 'requests.example' }
    expect(refuseExpectation(request, 'https://requests.example')).toMatchObject({ status: 417 })
    expect(refuseExpectation(request)).toMatchObject({ status: 403 })
    expect(refuseExpectation(asked)).toMatchObject({ status: 417 })
    expect(refuseExpectation({ ...asked, host: 'attacker.example' }, 'https://requests.example')).toMatchObject({
      status: 403,
    })
  })
})

test.each([
  [LIST_PATH, true],
  [MARKS_PATH, true],
  ['/api/unknown', true],
  ['/API/list', true],
  ['/Api', true],
  ['/apiary.js', false],
  ['/index.html', false],
  [SESSION_PATH, false],
  [`${SIGN_IN_ANSWER_PATH}?state=a`, false],
])('knows whether %s needs a session: %s', (path, isNeeded) => {
  expect(needsSession(path)).toBe(isNeeded)
})

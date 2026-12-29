import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { once } from 'node:events'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import { GMAIL_READ_ONLY_SCOPE, type GoogleClient } from '@open-requests/core/gmailSignIn'
import { describeInventedGoogle } from '@open-requests/core/inventedGoogle'
import {
  answerWith as answer,
  createFakeMailbox,
  refuseWith as refuse,
  type FakeAccount,
  type FakeAnswer,
  type FakeMailbox,
} from './fakeMailbox.ts'
import type { GoogleAddresses } from './googleClient.ts'

export type { FakeAccount, FakeAnswer } from './fakeMailbox.ts'

export type FakeRequest = { method: string; path: string; query: Record<string, string>; form: Record<string, string> }

export type FakeBehavior = {
  account: FakeAccount
  errorAtPermission: string | null
  givenScopes: string[]
  changedClaims: Record<string, unknown>
  changeIdentityToken: (token: string) => string
  answers: Record<string, FakeAnswer>
  silentPaths: string[]
  choices: { label: string; change: Partial<FakeBehavior> }[]
  arrivals: { label: string; arrive: () => void }[]
  delayInMilliseconds: number
}

export type FakeGoogle = {
  addresses: GoogleAddresses
  arrivalsAddress: string
  requests: FakeRequest[]
  behavior: FakeBehavior
  openMailbox: (account: FakeAccount) => FakeMailbox
  close: () => Promise<void>
}

export type PlaceOfFakeGoogle = { listenAddress: string; port: number; publicAddress: string }

type Permission = { given: FakeBehavior; query: Record<string, string> }

const LOCAL_ADDRESS = '127.0.0.1'
const ANY_FREE_PORT = 0
const ISSUER = 'https://accounts.google.com'
const LIFETIME_OF_TOKENS_IN_SECONDS = 3600
const KEY_LENGTH_IN_BITS = 2048
const GMAIL_PATH = '/gmail/v1/users/me'
const ARRIVALS_PATH = '/arrivals'
const TITLE_OF_PAGES = 'This is not Google. Nothing here is real'
const EMAIL_ARRIVED = '<p role="status">An email arrived in the invented mailbox. The next check finds it.</p>'
const HEADERS_OF_PAGES = { 'Content-Type': 'text/html; charset=utf-8' }
const EVERY_SCOPE = ['openid', 'https://www.googleapis.com/auth/userinfo.email', GMAIL_READ_ONLY_SCOPE]

const encodePart = (part: unknown): string => Buffer.from(JSON.stringify(part)).toString('base64url')

const readForm = async (request: IncomingMessage): Promise<Record<string, string>> => {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  return Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString()))
}

const createIdentityKey = () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: KEY_LENGTH_IN_BITS })
  const keyId = randomUUID()
  return {
    certificates: { [keyId]: publicKey.export({ type: 'spki', format: 'pem' }) },
    signIdentity: (claims: Record<string, unknown>): string => {
      const content = `${encodePart({ alg: 'RS256', kid: keyId, typ: 'JWT' })}.${encodePart(claims)}`
      return `${content}.${sign('sha256', Buffer.from(content), privateKey).toString('base64url')}`
    },
  }
}

const writePage = (content: string): string =>
  `<!doctype html><title>${TITLE_OF_PAGES}</title><h1>${TITLE_OF_PAGES}</h1>${content}`

export const startFakeGoogle = async (
  client: GoogleClient,
  account: FakeAccount,
  { listenAddress = LOCAL_ADDRESS, port = ANY_FREE_PORT, publicAddress }: Partial<PlaceOfFakeGoogle> = {},
): Promise<FakeGoogle> => {
  const { certificates, signIdentity } = createIdentityKey()
  const requests: FakeRequest[] = []
  const behavior: FakeBehavior = {
    account,
    errorAtPermission: null,
    givenScopes: EVERY_SCOPE,
    changedClaims: {},
    changeIdentityToken: (token) => token,
    answers: {},
    silentPaths: [],
    choices: [],
    arrivals: [],
    delayInMilliseconds: 0,
  }
  const permissions = new Map<string, Permission>()
  const refreshTokens = new Map<string, FakeAccount>()
  const accessTokens = new Map<string, FakeAccount>()

  const mailboxes = new Map<FakeAccount['threads'], FakeMailbox>()

  const openMailbox = (owner: FakeAccount): FakeMailbox => {
    const mailbox = mailboxes.get(owner.threads) ?? createFakeMailbox(owner)
    mailboxes.set(owner.threads, mailbox)
    return mailbox
  }

  const hasLastingPermission = ({ subject }: FakeAccount): boolean =>
    [...refreshTokens.values()].some((known) => known.subject === subject)

  const startAccess = (owner: FakeAccount) => {
    const accessToken = randomUUID()
    accessTokens.set(accessToken, owner)
    return { access_token: accessToken, expires_in: LIFETIME_OF_TOKENS_IN_SECONDS, token_type: 'Bearer' }
  }

  const listChoices = (query: Record<string, string>): string => {
    const links = behavior.choices.map(({ label }, index) => {
      const choice = new URLSearchParams({ ...query, choice: String(index) }).toString()
      return `<li><a href="/permission?${choice.replaceAll('&', '&amp;')}">${label}</a></li>`
    })
    return writePage(`<ul>${links.join('')}</ul>`)
  }

  const listArrivals = ({ arrived }: Record<string, string>): string => {
    const forms = behavior.arrivals.map(
      ({ label }, index) =>
        `<form method="post" action="${ARRIVALS_PATH}?arrival=${index}"><button>${label}</button></form>`,
    )
    return writePage(`${arrived === undefined ? '' : EMAIL_ARRIVED}${forms.join('')}`)
  }

  const givePermission = (query: Record<string, string>): string => {
    const given = { ...behavior, ...behavior.choices[Number(query.choice)]?.change }
    const returnAddress = new URL(query.redirect_uri ?? '')
    returnAddress.searchParams.set('state', query.state ?? '')
    if (given.errorAtPermission === null) {
      const code = randomUUID()
      permissions.set(code, { given, query })
      returnAddress.searchParams.set('code', code)
    } else {
      returnAddress.searchParams.set('error', given.errorAtPermission)
    }
    return returnAddress.href
  }

  const exchangeCode = ({ code = '', code_verifier = '', redirect_uri }: Record<string, string>): FakeAnswer => {
    const permission = permissions.get(code)
    permissions.delete(code)
    const proof = createHash('sha256').update(code_verifier).digest('base64url')
    if (permission?.query.code_challenge !== proof || permission.query.redirect_uri !== redirect_uri) {
      return refuse('invalid_grant')
    }
    const { given, query } = permission
    const { account: owner } = given
    const isLasting = query.access_type === 'offline' && (query.prompt === 'consent' || !hasLastingPermission(owner))
    const refreshToken = isLasting ? randomUUID() : undefined
    if (refreshToken !== undefined) refreshTokens.set(refreshToken, owner)
    const issuedAt = Math.floor(Date.now() / 1000)
    const identityToken = signIdentity({
      iss: ISSUER,
      aud: client.clientId,
      sub: owner.subject,
      email: owner.address,
      email_verified: true,
      nonce: query.nonce,
      iat: issuedAt,
      exp: issuedAt + LIFETIME_OF_TOKENS_IN_SECONDS,
      ...given.changedClaims,
    })
    return answer({
      ...startAccess(owner),
      scope: given.givenScopes.join(' '),
      id_token: given.changeIdentityToken(identityToken),
      refresh_token: refreshToken,
    })
  }

  const giveToken = (form: Record<string, string>): FakeAnswer => {
    if (form.client_id !== client.clientId || form.client_secret !== client.clientSecret) {
      return refuse('invalid_client', 401)
    }
    if (form.grant_type === 'authorization_code') return exchangeCode(form)
    const owner = refreshTokens.get(form.refresh_token ?? '')
    return owner ? answer(startAccess(owner)) : refuse('invalid_grant')
  }

  const withdrawPermission = (token: string): FakeAnswer => {
    const owner = refreshTokens.get(token) ?? accessTokens.get(token)
    if (owner === undefined) return refuse('invalid_token')
    for (const tokens of [refreshTokens, accessTokens]) {
      for (const [known, { subject }] of tokens) if (subject === owner.subject) tokens.delete(known)
    }
    return answer({})
  }

  const readGmail = (path: string, query: Record<string, string>, authorization = ''): FakeAnswer => {
    const owner = accessTokens.get(authorization.replace('Bearer ', ''))
    if (owner === undefined) return refuse('invalid_token', 401)
    return openMailbox(owner).answer(path.slice(GMAIL_PATH.length), query)
  }

  const chooseAnswer = ({ method, path, query, form }: FakeRequest, authorization: string | undefined): FakeAnswer => {
    const wanted = behavior.answers[path]
    if (wanted) return wanted
    switch (`${method} ${path}`) {
      case 'POST /token':
        return giveToken(form)
      case 'GET /certificates':
        return answer(certificates)
      case 'POST /revoke':
        return withdrawPermission(form.token ?? '')
      default:
        return method === 'GET' && path.startsWith(GMAIL_PATH)
          ? readGmail(path, query, authorization)
          : refuse('notFound', 404)
    }
  }

  const server = createServer(async (request, response) => {
    const { pathname: path, searchParams } = new URL(request.url ?? '/', `http://${LOCAL_ADDRESS}`)
    const asked = {
      method: request.method ?? '',
      path,
      query: Object.fromEntries(searchParams),
      form: await readForm(request),
    }
    requests.push(asked)
    if (behavior.silentPaths.includes(path)) return
    await wait(behavior.delayInMilliseconds)
    if (asked.method === 'GET' && path === '/permission') {
      if (behavior.choices.length > 0 && asked.query.choice === undefined) {
        response.writeHead(200, HEADERS_OF_PAGES).end(listChoices(asked.query))
        return
      }
      response.writeHead(302, { Location: givePermission(asked.query) }).end()
      return
    }
    if (asked.method === 'GET' && path === ARRIVALS_PATH) {
      response.writeHead(200, HEADERS_OF_PAGES).end(listArrivals(asked.query))
      return
    }
    const arrival = path === ARRIVALS_PATH ? behavior.arrivals[Number(asked.query.arrival)] : undefined
    if (asked.method === 'POST' && arrival) {
      arrival.arrive()
      response.writeHead(303, { Location: `${ARRIVALS_PATH}?arrived=${asked.query.arrival}` }).end()
      return
    }
    const { status, body } = chooseAnswer(asked, request.headers.authorization)
    response
      .writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': `max-age=${LIFETIME_OF_TOKENS_IN_SECONDS}`,
      })
      .end(JSON.stringify(body))
  }).listen(port, listenAddress)
  await once(server, 'listening')
  const address = publicAddress ?? `http://${LOCAL_ADDRESS}:${(server.address() as AddressInfo).port}`

  return {
    addresses: describeInventedGoogle(address),
    arrivalsAddress: `${address}${ARRIVALS_PATH}`,
    requests,
    behavior,
    openMailbox,
    close: async () => {
      server.closeAllConnections()
      server.close()
      await once(server, 'close')
    },
  }
}

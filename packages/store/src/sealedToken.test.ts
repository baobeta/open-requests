import { randomBytes, randomUUID } from 'node:crypto'
import { describe, expect, test } from 'vite-plus/test'
import { openToken, sealToken } from './sealedToken.ts'

const TOKEN = 'some-refresh-token'
const KEY_LENGTH_IN_BYTES = 32
const makeKey = (): string => randomBytes(KEY_LENGTH_IN_BYTES).toString('base64')

const tokenKey = makeKey()
const keys = { tokenKey, tokenKeyBefore: null }
const mia = randomUUID()
const tom = randomUUID()
const notOpened = { outcome: 'failed', reason: expect.stringContaining('could not be opened') }

const changeOneByte = (part: string, position: number): string => {
  const bytes = Buffer.from(part, 'base64url')
  const index = position < 0 ? bytes.length + position : position
  bytes.writeUInt8(bytes.readUInt8(index) ^ 1, index)
  return bytes.toString('base64url')
}

const splitSealed = (sealed: string): [string, string, string] => {
  const [version = '', nonce = '', content = ''] = sealed.split('.')
  return [version, nonce, content]
}

test('a sealed token opens for its own person', () => {
  expect(openToken(sealToken(TOKEN, mia, tokenKey), mia, keys)).toEqual({
    outcome: 'opened',
    token: TOKEN,
    mustBeSealedAgain: false,
  })
})

test('nobody can read the token in its sealed form', () => {
  const sealed = sealToken(TOKEN, mia, tokenKey)
  expect(sealed).toMatch(/^v1\.[\w-]{16}\.[\w-]+$/)
  expect(sealed).not.toContain(TOKEN)
  expect(Buffer.from(splitSealed(sealed)[2], 'base64url').toString('latin1')).not.toContain('refresh')
})

test('the same token looks different each time it is sealed', () => {
  const [first, second] = [sealToken(TOKEN, mia, tokenKey), sealToken(TOKEN, mia, tokenKey)]
  expect(splitSealed(first)[1]).not.toBe(splitSealed(second)[1])
  expect(splitSealed(first)[2]).not.toBe(splitSealed(second)[2])
})

describe('a sealed token does not open', () => {
  test('for another person', () => {
    expect(openToken(sealToken(TOKEN, mia, tokenKey), tom, keys)).toEqual(notOpened)
  })

  test.each([4, 8, 12, 13, 14, 15])('with a proof of only %i bytes, which is easier to guess', (length) => {
    const [version, nonce, proof] = splitSealed(sealToken('', mia, tokenKey))
    const shortProof = Buffer.from(proof, 'base64url').subarray(0, length).toString('base64url')
    expect(openToken([version, nonce, shortProof].join('.'), mia, keys)).toEqual(notOpened)
  })

  test('with another key', () => {
    const sealed = sealToken(TOKEN, mia, tokenKey)
    expect(openToken(sealed, mia, { tokenKey: makeKey(), tokenKeyBefore: null })).toEqual(notOpened)
    expect(openToken(sealed, mia, { tokenKey: makeKey(), tokenKeyBefore: makeKey() })).toEqual(notOpened)
  })

  test.each([
    ['the nonce', (nonce: string, content: string) => [changeOneByte(nonce, 0), content]],
    ['the first byte', (nonce: string, content: string) => [nonce, changeOneByte(content, 0)]],
    ['the last byte', (nonce: string, content: string) => [nonce, changeOneByte(content, -1)]],
  ])('after a change of %s', (_name, change) => {
    const [version, nonce, content] = splitSealed(sealToken(TOKEN, mia, tokenKey))
    expect(openToken([version, ...change(nonce, content)].join('.'), mia, keys)).toEqual(notOpened)
  })

  test.each(['', 'v1', 'v1..', 'v1.AAAA.AAAA', 'not sealed at all'])('when it was never sealed: "%s"', (text) => {
    expect(openToken(text, mia, keys)).toEqual(notOpened)
  })

  test('in a form that a later version of the tool wrote', () => {
    const sealed = sealToken(TOKEN, mia, tokenKey).replace(/^v1/, 'v2')
    expect(openToken(sealed, mia, keys)).toEqual(notOpened)
  })

  test('and the failure names no part of the token, the person or the key', () => {
    const sealed = sealToken(TOKEN, mia, tokenKey)
    const failure = JSON.stringify(openToken(sealed, tom, keys))
    for (const secret of [TOKEN, sealed, ...splitSealed(sealed).slice(1), mia, tom, tokenKey])
      expect(failure).not.toContain(secret)
  })
})

describe('after the key was changed', () => {
  test('the earlier key still opens the token, and says that it must be sealed again', () => {
    const sealed = sealToken(TOKEN, mia, tokenKey)
    const changedKeys = { tokenKey: makeKey(), tokenKeyBefore: tokenKey }
    expect(openToken(sealed, mia, changedKeys)).toEqual({ outcome: 'opened', token: TOKEN, mustBeSealedAgain: true })
    expect(openToken(sealed, tom, changedKeys)).toEqual(notOpened)
  })

  test('a token that was sealed again needs only the new key', () => {
    const sealed = sealToken(TOKEN, mia, tokenKey)
    expect(openToken(sealed, mia, { tokenKey, tokenKeyBefore: makeKey() })).toMatchObject({ mustBeSealedAgain: false })
  })
})

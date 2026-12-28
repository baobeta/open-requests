import { describe, expect, test } from 'vite-plus/test'
import { findKindOfProblem, isAlreadyWithdrawn, mustWaitForGoogle, nameCauseAtGoogle } from './googleProblem.ts'

describe('a problem with Google', () => {
  const legacy = (reason: string) => ({ error: { code: 403, message: 'No', errors: [{ reason }] } })

  test.each([
    ['an ended sign-in', { status: 400, answer: { error: 'invalid_grant' } }, 'sign-in'],
    ['a refused sign-in', { status: 401, answer: legacy('authError') }, 'sign-in'],
    ['a missing permission', { status: 403, answer: legacy('insufficientPermissions') }, 'sign-in'],
    ['a wrong client', { status: 401, answer: { error: 'invalid_client' } }, 'client'],
    ['a disabled API', { status: 403, answer: legacy('accessNotConfigured') }, 'disabled'],
    [
      'a disabled API in the new form',
      { status: 403, answer: { error: { details: [{ reason: 'SERVICE_DISABLED' }] } } },
      'disabled',
    ],
    ['a rule of the firm', { status: 403, answer: legacy('domainPolicy') }, 'firm'],
    ['too many requests', { status: 403, answer: legacy('userRateLimitExceeded') }, 'too-fast'],
    ['no connection', { code: 'ENOTFOUND' }, 'unreachable'],
    ['a server error', { status: 503, answer: '<html>' }, 'unreachable'],
  ])('has a kind: %s', (_name, problem, kind) => {
    expect(findKindOfProblem(problem)).toBe(kind)
  })

  test('is worth a pause only when Google limits the speed', () => {
    expect(mustWaitForGoogle({ status: 429 })).toBe(true)
    expect(mustWaitForGoogle({ status: 403, answer: legacy('userRateLimitExceeded') })).toBe(true)
    expect(mustWaitForGoogle({ status: 403, answer: legacy('rateLimitExceeded') })).toBe(true)
    expect(mustWaitForGoogle({ status: 403, answer: legacy('dailyLimitExceeded') })).toBe(false)
    expect(mustWaitForGoogle({ status: 401 })).toBe(false)
  })
})

describe('what a problem means for the sign-in of a person', () => {
  test.each([
    ['an ended or withdrawn sign-in', { status: 400, answer: { error: 'invalid_grant' } }],
    ['an access token that is not accepted', { status: 401 }],
    [
      'a sign-in without the permission for Gmail',
      { status: 403, answer: { error: { errors: [{ reason: 'insufficientPermissions' }] } } },
    ],
  ])('%s needs a new sign-in, and no pause', (_name, problem) => {
    expect(findKindOfProblem(problem)).toBe('sign-in')
    expect(mustWaitForGoogle(problem)).toBe(false)
  })

  test.each([
    ['a pause that Google asks for', { status: 429 }],
    ['a pause with a reason', { status: 403, answer: { error: { errors: [{ reason: 'rateLimitExceeded' }] } } }],
    ['a wrong client', { status: 401, answer: { error: 'invalid_client' } }],
    ['a rule of the firm', { status: 403, answer: { error: { errors: [{ reason: 'domainPolicy' }] } } }],
    ['a problem at Google', { status: 503 }],
    ['no connection', { code: 'ECONNREFUSED' }],
  ])('%s does not need a new sign-in', (_name, problem) => {
    expect(findKindOfProblem(problem)).not.toBe('sign-in')
  })

  test('a permission that Google no longer knows is already withdrawn', () => {
    expect(isAlreadyWithdrawn({ status: 400, answer: { error: 'invalid_token' } })).toBe(true)
    expect(isAlreadyWithdrawn({ status: 400, answer: { error: 'invalid_request' } })).toBe(false)
    expect(isAlreadyWithdrawn({ code: 'ECONNREFUSED' })).toBe(false)
    expect(isAlreadyWithdrawn({ status: 401, answer: { error: 'invalid_client' } })).toBe(false)
    expect(isAlreadyWithdrawn({ status: 400, answer: { error: 'invalid_grant' } })).toBe(false)
  })
})

describe('the cause of a problem for the terminal', () => {
  test.each([
    [{ status: 401, answer: { error: 'invalid_client' } }, '401 invalid_client'],
    [{ status: 503 }, '503'],
    [{ code: 'ECONNREFUSED' }, 'ECONNREFUSED'],
    [{}, 'unknown error'],
    [{ status: 400, answer: { error: 'mia@firm.example refused' } }, '400'],
    [{ status: 400, answer: { error: 'invalid_grant', error_description: 'mia@firm.example' } }, '400 invalid_grant'],
    [{ status: 400, answer: { error: 'word-of-a-person' } }, '400'],
    [{ status: 400, answer: { error: 'redirect_uri_mismatch' } }, '400 redirect_uri_mismatch'],
    [{ code: 'some text with spaces' }, 'unknown error'],
  ])('has only a status and a code: %o', (problem, cause) => {
    expect(nameCauseAtGoogle(problem)).toBe(cause)
  })
})

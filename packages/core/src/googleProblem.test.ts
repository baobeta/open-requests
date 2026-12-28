import { describe, expect, test } from 'vite-plus/test'
import { describeGoogleProblem, mustWaitForGoogle } from './googleProblem.ts'

describe('a problem with Google', () => {
  const legacy = (reason: string) => ({ error: { code: 403, message: 'No', errors: [{ reason }] } })

  test.each([
    ['an ended sign-in', { status: 400, answer: { error: 'invalid_grant' } }, 'vp run gmail-connect'],
    ['a refused sign-in', { status: 401, answer: legacy('authError') }, 'vp run gmail-connect'],
    ['a missing permission', { status: 403, answer: legacy('insufficientPermissions') }, 'vp run gmail-connect'],
    ['a wrong client', { status: 401, answer: { error: 'invalid_client' } }, 'GOOGLE_CLIENT_ID'],
    ['a disabled API', { status: 403, answer: legacy('accessNotConfigured') }, 'Enable the Gmail API'],
    [
      'a disabled API in the new form',
      { status: 403, answer: { error: { details: [{ reason: 'SERVICE_DISABLED' }] } } },
      'Enable the Gmail API',
    ],
    ['a rule of the firm', { status: 403, answer: legacy('domainPolicy') }, 'administrator'],
    ['too many requests', { status: 403, answer: legacy('userRateLimitExceeded') }, 'smaller --limit'],
    ['no connection', { code: 'ENOTFOUND' }, 'ENOTFOUND'],
    ['a server error', { status: 503, answer: '<html>' }, '503'],
  ])('is explained: %s', (_name, problem, words) => {
    expect(describeGoogleProblem(problem)).toContain(words)
  })

  test('never shows unknown text', () => {
    expect(describeGoogleProblem({ code: 'token abc was refused' })).toContain('unknown error')
  })

  test('is worth a pause only when Google limits the speed', () => {
    expect(mustWaitForGoogle({ status: 429 })).toBe(true)
    expect(mustWaitForGoogle({ status: 403, answer: legacy('userRateLimitExceeded') })).toBe(true)
    expect(mustWaitForGoogle({ status: 403, answer: legacy('rateLimitExceeded') })).toBe(true)
    expect(mustWaitForGoogle({ status: 403, answer: legacy('dailyLimitExceeded') })).toBe(false)
    expect(mustWaitForGoogle({ status: 401 })).toBe(false)
  })
})

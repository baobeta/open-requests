import { describe, expect, test } from 'vitest'
import { onTimeRequest, settings } from './fixtures'
import { judgeFirstReply, judgeFullAnswer } from './judge'

describe('first reply', () => {
  test('is on time on the second working day', () => {
    expect(judgeFirstReply(onTimeRequest({ firstReply: '2026-10-07' }), settings())).toEqual({ status: 'on-time', workingDaysElapsed: 2 })
  })
  test('is late on the third working day', () => {
    expect(judgeFirstReply(onTimeRequest({ firstReply: '2026-10-08' }), settings())).toEqual({ status: 'late', workingDaysElapsed: 3 })
  })
  test('is late when there is still none on the check date', () => {
    expect(judgeFirstReply(onTimeRequest({ firstReply: '' }), settings()).status).toBe('late')
  })
  test('is open when the limit has not passed on the check date', () => {
    const r = onTimeRequest({ received: '2026-12-24', firstReply: '' })
    expect(judgeFirstReply(r, settings())).toEqual({ status: 'open', workingDaysElapsed: 1 })
  })
  test('cannot be judged without the date received', () => {
    expect(judgeFirstReply(onTimeRequest({ received: '' }), settings()).status).toBe('unknown')
  })
})

describe('full answer', () => {
  test('is on time on the date needed', () => {
    expect(judgeFullAnswer(onTimeRequest({ fullAnswer: '2026-10-16' }), settings())).toBe('on-time')
  })
  test('is late the day after', () => {
    expect(judgeFullAnswer(onTimeRequest({ fullAnswer: '2026-10-17' }), settings())).toBe('late')
  })
  test('is late when missing and the date has passed', () => {
    expect(judgeFullAnswer(onTimeRequest({ fullAnswer: '' }), settings())).toBe('late')
  })
  test('is open when missing and the date has not passed', () => {
    expect(judgeFullAnswer(onTimeRequest({ fullAnswer: '', needed: '2027-01-15' }), settings())).toBe('open')
  })
  test('is never called late without a date to judge against', () => {
    expect(judgeFullAnswer(onTimeRequest({ needed: '', fullAnswer: '' }), settings())).toBe('no-date')
  })
})

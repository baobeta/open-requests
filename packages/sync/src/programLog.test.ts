import { spawnSync } from 'node:child_process'
import { expect, test } from 'vite-plus/test'
import { createProgramLog, createReport } from './programLog.ts'

const LONGEST_RUN_IN_MILLISECONDS = 20_000

const collect = () => {
  const lines: string[] = []
  const log = createProgramLog({ write: (line) => lines.push(line) })
  return { log, readEntries: () => lines.map((line) => JSON.parse(line)) }
}

test('a report is one line of JSON with a time, a level and the text', () => {
  const { log, readEntries } = collect()
  createReport(log)('The emails could not be checked')
  expect(readEntries()).toEqual([
    {
      level: 'error',
      time: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
      event: 'report',
      text: 'The emails could not be checked',
    },
  ])
})

test('every line of one request has its id', () => {
  const { log, readEntries } = collect()
  createReport(log.child({ requestId: 'some-id' }))('Something failed')
  expect(readEntries()).toMatchObject([{ requestId: 'some-id', text: 'Something failed' }])
})

test('whatever a library logs, its words never reach the log', () => {
  const { log, readEntries } = collect()
  const error = Object.assign(new Error('Failed query: some-secret'), { params: ['some-secret'] })
  log.error(error)
  log.error({ err: error }, 'some-secret')
  log.warn('some-secret %s', 'some-secret')
  log.info({ req: { url: '/?code=some-secret' } }, 'some-secret')
  expect(readEntries()).toHaveLength(3)
  expect(JSON.stringify(readEntries())).not.toContain('some-secret')
})

test.each([
  ['an error that nobody handles', 'throw error'],
  ['a promise that nobody handles', 'void Promise.reject(error)'],
])(
  '%s ends the program, and only its code is in the log',
  { timeout: 2 * LONGEST_RUN_IN_MILLISECONDS },
  (_name, fail) => {
    const code = `
    import { createProgramLog, createReport, endOnUnexpectedError } from './src/programLog.ts'
    endOnUnexpectedError(createReport(createProgramLog()))
    const error = Object.assign(new Error('Failed query: some-secret'), { code: '57P01' })
    ${fail}
  `
    const { status, stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '--eval', code], {
      encoding: 'utf8',
      timeout: LONGEST_RUN_IN_MILLISECONDS,
    })
    expect(status).toBe(1)
    expect(JSON.parse(stdout)).toMatchObject({
      level: 'error',
      text: 'The program ends because of an unexpected error (57P01)',
    })
    expect(stderr).toBe('')
  },
)

import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vite-plus/test'
import { findFreePort } from './testPorts.ts'

const LONGEST_TEST_IN_MILLISECONDS = 30_000
const LONGEST_RUN_IN_MILLISECONDS = 20_000

let folder: string
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'open-requests-trial-google-'))
  await writeFile(join(folder, 'client-secret'), 'some-secret\n')
})
afterAll(() => rm(folder, { recursive: true }))

const start = (settings: Record<string, string>) => {
  const program = spawn(process.execPath, ['src/trialGoogleCommand.ts'], {
    env: {
      ...process.env,
      GOOGLE_CLIENT_ID: 'some-id',
      GOOGLE_CLIENT_SECRET: '',
      GOOGLE_CLIENT_SECRET_FILE: join(folder, 'client-secret'),
      LISTEN_ADDRESS: '',
      ...settings,
    },
    timeout: LONGEST_RUN_IN_MILLISECONDS,
    killSignal: 'SIGKILL',
  })
  const printed = { text: '' }
  program.stderr.on('data', (text: Buffer) => (printed.text += text.toString()))
  return { program, printed }
}

test(
  'the invented Google of a trial answers under the one address that browser and page use, and ends when it is asked',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  async () => {
    const port = await findFreePort()
    const address = `http://invented-google.localhost:${port}`
    const { program, printed } = start({ INVENTED_GOOGLE_ADDRESS: address })
    await expect.poll(() => printed.text, { timeout: LONGEST_RUN_IN_MILLISECONDS }).toContain(`${address}/arrivals`)
    const page = await (await fetch(`http://127.0.0.1:${port}/arrivals`)).text()
    expect(page).toContain('A new email for Mia Berg arrives')
    const refused = await fetch(`http://127.0.0.1:${port}/token`, {
      method: 'POST',
      body: new URLSearchParams({ client_id: 'some-id', client_secret: 'some-secret', grant_type: 'refresh_token' }),
    })
    expect(await refused.json()).toMatchObject({ error: 'invalid_grant' })
    program.kill('SIGTERM')
    const [exitCode] = await once(program, 'close')
    expect(exitCode).toBe(0)
    expect(printed.text).not.toContain('some-secret')
  },
)

test('the invented Google does not start without its address', { timeout: LONGEST_TEST_IN_MILLISECONDS }, async () => {
  const { program, printed } = start({ INVENTED_GOOGLE_ADDRESS: '' })
  const [exitCode] = await once(program, 'close')
  expect(exitCode).toBe(1)
  expect(printed.text).toContain('INVENTED_GOOGLE_ADDRESS')
})

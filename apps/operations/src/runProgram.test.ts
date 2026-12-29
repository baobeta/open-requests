import { open, readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vite-plus/test'
import { runProgram } from './runProgram.ts'

const NODE = process.execPath

test('the output and the complaints of a program come back apart, with its exit code', async () => {
  const code = "process.stdout.write('done\\n'); process.stderr.write('some warning\\n'); process.exitCode = 3"
  expect(await runProgram(NODE, ['--eval', code])).toEqual({ exitCode: 3, output: 'done', complaints: 'some warning' })
})

test('a program reads what it is given, and its output can go straight into a file', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'open-requests-run-'))
  const file = await open(join(folder, 'output'), 'wx')
  const run = await runProgram(NODE, ['--eval', 'process.stdin.pipe(process.stdout)'], {
    input: 'some text',
    outputFile: file.fd,
  })
  await file.close()
  expect(run).toMatchObject({ exitCode: 0, output: '' })
  expect(await readFile(join(folder, 'output'), 'utf8')).toBe('some text')
  await rm(folder, { recursive: true })
})

test('a program that does not exist is an error with its name', async () => {
  await expect(runProgram('no-such-program', [])).rejects.toThrow('no-such-program')
})

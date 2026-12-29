import { spawn, type StdioOptions } from 'node:child_process'

export type Finished = { exitCode: number; output: string; complaints: string }

export type RunOptions = {
  environment?: NodeJS.ProcessEnv
  folder?: string
  shows?: 'nothing' | 'everything'
  outputFile?: number
  input?: string
  inputFile?: number
  readOutput?: (part: Buffer) => void
  signal?: AbortSignal | undefined
}

export const runProgram = (
  command: string,
  options: string[],
  {
    environment = process.env,
    folder = process.cwd(),
    shows = 'nothing',
    outputFile,
    input = '',
    inputFile,
    readOutput,
    signal,
  }: RunOptions = {},
): Promise<Finished> =>
  new Promise((resolve, reject) => {
    const isShown = shows === 'everything'
    const stdio: StdioOptions = isShown
      ? ['ignore', 'inherit', 'inherit']
      : [inputFile ?? 'pipe', outputFile ?? 'pipe', 'pipe']
    const program = spawn(command, options, {
      cwd: folder,
      env: environment,
      stdio,
      detached: !isShown,
      ...(signal ? { signal } : {}),
    })
    const output: Buffer[] = []
    const complaints: Buffer[] = []
    program.stdout?.on('data', readOutput ?? ((part: Buffer) => output.push(part)))
    program.stderr?.on('data', (part: Buffer) => complaints.push(part))
    program.stdin?.on('error', () => {})
    program.stdin?.end(input)
    program.on('error', reject)
    program.on('close', (exitCode) =>
      resolve({
        exitCode: exitCode ?? 1,
        output: Buffer.concat(output).toString().trim(),
        complaints: Buffer.concat(complaints).toString().trim(),
      }),
    )
  })

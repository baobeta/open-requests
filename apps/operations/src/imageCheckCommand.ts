import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import {
  findProblemsOfImage,
  NAMES_OF_IMAGES,
  searchMarks,
  type LookAtImage,
  type NameOfImage,
  type RefusalOfProgram,
} from '@open-requests/core/imageCheck'
import { askDocker, removeContainer, runDocker } from './docker.ts'
import { REPOSITORY } from './folders.ts'
import { runCommand } from './runCommand.ts'
import { runProgram } from './runProgram.ts'

const ID = randomUUID()
const CONTAINER = `open-requests-image-check-${ID}`
const KNOWN_TEXT = `known-text-${ID}`
const FILE_WITH_KNOWN_TEXT = 'packages/core/src/knownText.ts'
const PLACES_FOR_SECRETS = [
  '.env',
  '.env.local',
  '.npmrc',
  'token-key',
  'settings.env',
  'apps/server/.env',
  'apps/server/src/.env',
  'apps/server/src/production.env',
  'apps/web/.env',
  'packages/core/.env.production',
  'packages/store/data/token-key',
  'data/database/PG_VERSION',
  'data/token-key',
  'drafts/answer.txt',
  'apps/cli/results/result.json',
  'docs/note.md',
  '.git/config',
]
const NAME_OF_MARKED_VARIABLE = 'DOCKER_MARKED_SECRET'
const INVENTED_SETTINGS = {
  GOOGLE_CLIENT_ID: 'invented-client',
  GOOGLE_CLIENT_SECRET: 'invented-secret',
  TOKEN_KEY: Buffer.alloc(32, 1).toString('base64'),
  SIGN_IN_ADDRESSES: 'mia@firm.example',
  GMAIL_LABEL: 'Clients',
}
const LONGEST_REFUSAL_IN_MILLISECONDS = 20_000
const MIGRATION = ['packages/store/src/migrateCommand.ts', '--needs-server']

const markOf = (place: string): string => `marked-secret-${ID}-${place}`
const tagOf = (name: NameOfImage): string => `open-requests-${name}:check-${ID}`

const askProgram = async (command: string, options: string[], folder?: string): Promise<string> => {
  const { exitCode, output, complaints } = await runProgram(command, options, folder === undefined ? {} : { folder })
  if (exitCode !== 0) throw new Error(`${command} ended with ${exitCode}\n${complaints}`)
  return output
}

const isFile = async (path: string): Promise<boolean> =>
  stat(path).then(
    (found) => found.isFile(),
    () => false,
  )

const copyRepositoryWithMarks = async (folder: string): Promise<void> => {
  const listed = await askProgram('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], REPOSITORY)
  for (const file of listed.split('\0').filter((name) => name !== '')) {
    if (!(await isFile(join(REPOSITORY, file)))) continue
    await mkdir(dirname(join(folder, file)), { recursive: true })
    await copyFile(join(REPOSITORY, file), join(folder, file))
  }
  await writeFile(join(folder, FILE_WITH_KNOWN_TEXT), `export const KNOWN_TEXT = '${KNOWN_TEXT}'\n`)
  for (const place of PLACES_FOR_SECRETS) {
    await mkdir(dirname(join(folder, place)), { recursive: true })
    await writeFile(join(folder, place), `${markOf(place)}\n`)
  }
}

const buildImage = async (name: NameOfImage, folder: string, signal: AbortSignal): Promise<void> => {
  console.log(`Building the image ${name}`)
  await askDocker(['build', '--target', name, '--tag', tagOf(name), folder], {
    added: { [NAME_OF_MARKED_VARIABLE]: markOf(NAME_OF_MARKED_VARIABLE) },
    signal,
  })
}

const searchLayer = async (layer: string, marks: string[]): Promise<string[]> => {
  const found = new Set<string>()
  let rest = ''
  const { exitCode } = await runProgram('tar', ['-xOf', layer], {
    readOutput: (part) => {
      const searched = searchMarks(rest + part.toString('latin1'), marks)
      for (const mark of searched.found) found.add(mark)
      rest = searched.rest
    },
  })
  if (exitCode !== 0) throw new Error('A layer of the image could not be read')
  return [...found]
}

const readSavedImage = async (folder: string): Promise<{ layers: string[]; description: string }> => {
  const manifest = await readFile(join(folder, 'manifest.json'), 'utf8')
  const [image] = JSON.parse(manifest) as { Config: string; Layers: string[] }[]
  if (image === undefined) throw new Error('Docker saved no image')
  const settings = await readFile(join(folder, image.Config), 'utf8')
  return { layers: image.Layers.map((layer) => join(folder, layer)), description: manifest + settings }
}

const lookIntoLayers = async (name: NameOfImage, folder: string) => {
  const saved = join(folder, `${name}.tar`)
  const unpacked = join(folder, name)
  await askDocker(['save', '--output', saved, tagOf(name)])
  await mkdir(unpacked)
  await askProgram('tar', ['-xf', saved, '-C', unpacked])
  const { layers, description } = await readSavedImage(unpacked)
  const places = [...PLACES_FOR_SECRETS, NAME_OF_MARKED_VARIABLE]
  const marks = [...places.map(markOf), KNOWN_TEXT]
  const found = searchMarks(description, marks).found
  const files: string[] = []
  for (const layer of layers) {
    files.push(...(await askProgram('tar', ['-tf', layer])).split('\n'))
    found.push(...(await searchLayer(layer, marks)))
  }
  return {
    files,
    foundSecrets: places.filter((place) => found.includes(markOf(place))),
    foundKnownText: found.includes(KNOWN_TEXT),
  }
}

const runInImage = (name: NameOfImage, options: string[], program: string[] = []) =>
  runDocker(['run', '--rm', '--name', CONTAINER, '--network', 'none', ...options, tagOf(name), ...program])

const endLateProgram = async (ended: AbortSignal): Promise<void> => {
  try {
    await wait(LONGEST_REFUSAL_IN_MILLISECONDS, undefined, { signal: ended })
    await runDocker(['kill', CONTAINER])
  } catch (error) {
    if (!ended.aborted) throw error
  }
}

const tryWithoutDatabase = async (name: NameOfImage, program: string, command: string[]): Promise<RefusalOfProgram> => {
  const settings = Object.entries(INVENTED_SETTINGS).flatMap(([setting, value]) => ['--env', `${setting}=${value}`])
  const ended = new AbortController()
  const lateEnd = endLateProgram(ended.signal)
  const { exitCode, output, complaints } = await runInImage(name, settings, command)
  ended.abort()
  await lateEnd
  return { program, exitCode, text: `${output}\n${complaints}` }
}

const lookAtImage = async (name: NameOfImage, folder: string): Promise<LookAtImage> => {
  console.log(`Looking into the image ${name}`)
  const layers = await lookIntoLayers(name, folder)
  const user = await runInImage(name, ['--entrypoint', 'id'], ['-u'])
  const change = await runInImage(name, ['--entrypoint', 'sh'], ['-c', 'touch /app/new || touch /app/package.json'])
  return {
    name,
    ...layers,
    userId: user.output,
    changedItsOwnFiles: change.exitCode === 0,
    refusals: [
      await tryWithoutDatabase(name, name, []),
      ...(name === 'worker' ? [await tryWithoutDatabase(name, 'migrate', MIGRATION)] : []),
    ],
  }
}

const folder = await mkdtemp(join(tmpdir(), 'open-requests-image-check-'))

const removeImage = async (name: NameOfImage): Promise<boolean> => {
  const known = await runDocker(['image', 'inspect', tagOf(name)])
  return known.exitCode !== 0 || (await runDocker(['image', 'rm', tagOf(name)])).exitCode === 0
}

await runCommand({
  run: async (signal) => {
    const repository = join(folder, 'repository')
    await copyRepositoryWithMarks(repository)
    const problems: string[] = []
    for (const name of NAMES_OF_IMAGES) {
      await buildImage(name, repository, signal)
      const look = await lookAtImage(name, folder)
      signal.throwIfAborted()
      console.log(`${look.files.length} entries in the layers of ${name}, user ${look.userId}`)
      problems.push(...findProblemsOfImage(look))
    }
    for (const problem of problems) console.error(problem)
    if (problems.length === 0)
      console.log('Both images are fine: no secret, no .env file, no rights, no start without a database')
    return problems.length === 0 ? 0 : 1
  },
  cleanUp: async () => {
    const isRemoved = [await removeContainer(CONTAINER)]
    for (const name of NAMES_OF_IMAGES) isRemoved.push(await removeImage(name))
    await rm(folder, { recursive: true, force: true })
    return isRemoved.every(Boolean)
  },
})

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vite-plus/test'

const COMMENT_START = /(?:^|[\s;,{}()\w\]])\/[/*]/gm
const COMMENT_IN_MARKUP = /<!--|[>"'`]\/[/*]/g
const HTML_FROM_TEXT = /\bv-html\b|(?:inner|outer)-?html\b|insertAdjacentHTML|\bsrcdoc\b/gi
const IMPURE_CODE =
  /\basync\b|\bawait [\w.]+\(|\bPromise\b|\b(?:console|process|localStorage|window|document)\.|\b(?:fetch|setTimeout|setInterval)\(|Date\.now|new Date\(\)|Math\.random/g
const IMPORT_PATH = /(?:from|import)\s*\(?\s*'([^']+)'/g
const PURE_IMPORT = /^(?:zod|\.\/\w+\.ts|@open-requests\/core\/\w+)$/
const FEWEST_SOURCE_FILES = 200
const FEWEST_PURE_FILES = 80
const FEWEST_PAGE_FILES = 30
const WORKSPACE_ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const SOURCE_FOLDERS = ['apps', 'packages', 'tooling']
const ROOT_CONFIG_FILES = ['vite.config.ts']
const CHECKED_FILE = /\.(?:tsx?|css|vue|html)$/
const FOLDER_NOT_WRITTEN_BY_US = /(?:^|\/)(?:node_modules|dist)\//
const PURE_FOLDER = /^packages\/(?:core|cases)\/src\//
const PAGE_FOLDER = /^apps\/web\/src\//
const CHECK_SWITCHED_OFF = /\b(?:fmt|lint|typeAware)\s*:\s*false\b/g
const QUALITY_BLOCKS = ['fmt', 'lint', 'staged']
const CHECK_IN_VERIFY = 'vp check --deny-warnings'

const findComments = (source: string): string[] => source.match(COMMENT_START) ?? []
const findCommentsInMarkup = (source: string): string[] => [
  ...findComments(source),
  ...(source.match(COMMENT_IN_MARKUP) ?? []),
]
const findHtmlFromText = (source: string): string[] => source.match(HTML_FROM_TEXT) ?? []
const findImpureCode = (source: string): string[] => source.match(IMPURE_CODE) ?? []
const findSwitchedOffChecks = (source: string): string[] => source.match(CHECK_SWITCHED_OFF) ?? []
const findMissingQualityBlocks = (source: string): string[] =>
  QUALITY_BLOCKS.filter((block) => !new RegExp(`^  ${block}: \\{`, 'm').test(source))
const readRootFile = (path: string): string => readFileSync(join(WORKSPACE_ROOT, path), 'utf8')
const findForbiddenImports = (source: string): string[] =>
  [...source.matchAll(IMPORT_PATH)].map(([, path = '']) => path).filter((path) => !PURE_IMPORT.test(path))

const listFilesBelow = (folder: string): string[] =>
  readdirSync(join(WORKSPACE_ROOT, folder), { recursive: true, encoding: 'utf8' }).map((path) => `${folder}/${path}`)

const sourceFiles = [...SOURCE_FOLDERS.flatMap(listFilesBelow), ...ROOT_CONFIG_FILES]
  .filter((path) => CHECKED_FILE.test(path) && !FOLDER_NOT_WRITTEN_BY_US.test(path))
  .map((path) => ({ path, source: readFileSync(join(WORKSPACE_ROOT, path), 'utf8') }))

const isMarkup = (path: string): boolean => /\.(?:vue|html)$/.test(path)
const pageFiles = sourceFiles.filter(({ path }) => PAGE_FOLDER.test(path) && !path.includes('.test.'))
const pureFiles = sourceFiles.filter(({ path }) => PURE_FOLDER.test(path) && !path.includes('.test.'))

describe('the checks notice broken rules', () => {
  const slash = '/'

  test.each([
    `const a = 1 ${slash}/ why`,
    `${slash}* why */ const a = 1`,
    `{${slash}* why */}`,
    `const a = 1${slash}* why */`,
    `[1]${slash}/ why`,
  ])('comment: %s', (source) => {
    expect(findComments(source)).not.toEqual([])
  })

  test.each([
    `<script setup lang="ts">\nconst a = 1 ${slash}/ why\n</script>`,
    `<script setup lang="ts">${slash}/ why\n</script>`,
    `<script setup lang="ts">\n${slash}** why */\n</script>`,
    '<template>\n  <!-- why -->\n  <p>Text</p>\n</template>',
    `<template><p>{{ ${slash}* why */ text }}</p></template>`,
    `<template><button @click="${slash}* why */ clear()">Clear</button></template>`,
    `<style scoped>\np { color: red; ${slash}* why */ }\n</style>`,
    `<style>${slash}* why */</style>`,
  ])('comment in a Vue file: %s', (source) => {
    expect(findCommentsInMarkup(source)).not.toEqual([])
  })

  test('a Vue file without comments is accepted', () => {
    const source =
      '<script setup lang="ts">\nconst page = "https://firm.example"\n</script>\n<template>\n  <a :href="page">1 / 2</a><br />\n</template>'
    expect(findCommentsInMarkup(source)).toEqual([])
    expect(findHtmlFromText(source)).toEqual([])
  })

  test.each([
    '<p v-html="body" />',
    '<p :innerHTML="body" />',
    '<p :inner-html.prop="body" />',
    '<iframe :srcdoc="body" />',
    'element.outerHTML = body',
    "element.insertAdjacentHTML('beforeend', body)",
    '<p dangerouslySetInnerHTML={{ __html: body }} />',
  ])('text that could run as part of the page: %s', (source) => {
    expect(findHtmlFromText(source)).not.toEqual([])
  })

  test('a web address is not a comment', () => {
    expect(findComments("const page = 'https://firm.example'")).toEqual([])
  })

  test.each(['await load()', 'console.log(1)', 'new Date()', 'Date.now()', 'Math.random()', 'fetch(page)'])(
    'impure code: %s',
    (source) => {
      expect(findImpureCode(source)).not.toEqual([])
    },
  )

  test.each(["import { a } from '../shell/a.ts'", "import { a } from 'node:fs'", "import('@anthropic-ai/sdk')"])(
    'import: %s',
    (source) => {
      expect(findForbiddenImports(source)).not.toEqual([])
    },
  )

  test.each([
    '@open-requests/files/draftStore',
    '@open-requests/mailbox/finders',
    '@open-requests/core/../files/draftStore',
    '../files/draftStore.ts',
    'fastify',
  ])('an import from the shell in the core: %s', (path) => {
    expect(findForbiddenImports(`import { something } from '${path}'`)).not.toEqual([])
  })

  test.each(['zod', './mail.ts', '@open-requests/core/mail'])('an import that the core may use: %s', (path) => {
    expect(findForbiddenImports(`import { something } from '${path}'`)).toEqual([])
  })
})

test.each(sourceFiles)('$path has no comments', ({ path, source }) => {
  expect(isMarkup(path) ? findCommentsInMarkup(source) : findComments(source)).toEqual([])
})

test.each(pageFiles)('$path shows emails and drafts only as text', ({ source }) => {
  expect(findHtmlFromText(source)).toEqual([])
})

test.each(['check: { lint: false }', 'check: { fmt: false }', 'options: { typeAware: false }'])(
  'a switched off check is noticed: %s',
  (source) => {
    expect(findSwitchedOffChecks(source)).not.toEqual([])
  },
)

test('a missing quality block is noticed', () => {
  expect(findMissingQualityBlocks('export default defineConfig({\n  fmt: {\n  },\n})')).toEqual(['lint', 'staged'])
})

test('format, lint and the check of staged files are switched on', () => {
  const settings = readRootFile('vite.config.ts')
  expect(findSwitchedOffChecks(settings)).toEqual([])
  expect(findMissingQualityBlocks(settings)).toEqual([])
})

test('the verify command checks format and lint', () => {
  expect(JSON.parse(readRootFile('package.json')).scripts.verify).toContain(CHECK_IN_VERIFY)
})

test('the checks read the files of every package', () => {
  expect(sourceFiles.length).toBeGreaterThan(FEWEST_SOURCE_FILES)
  expect(pureFiles.length).toBeGreaterThan(FEWEST_PURE_FILES)
  expect(pageFiles.length).toBeGreaterThan(FEWEST_PAGE_FILES)
})

test.each(pureFiles)('$path is pure', ({ source }) => {
  expect(findForbiddenImports(source)).toEqual([])
  expect(findImpureCode(source)).toEqual([])
})

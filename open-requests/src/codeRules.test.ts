import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vite-plus/test'

const COMMENT_START = /(?:^|[\s;,{}()\w\]])\/[/*]/gm
const COMMENT_IN_MARKUP = /<!--|[>"'`]\/[/*]/g
const HTML_FROM_TEXT = /\bv-html\b|(?:inner|outer)-?html\b|insertAdjacentHTML|\bsrcdoc\b/gi
const IMPURE_CODE =
  /\basync\b|\bawait [\w.]+\(|\bPromise\b|\b(?:console|process|localStorage|window|document)\.|\b(?:fetch|setTimeout|setInterval)\(|Date\.now|new Date\(\)|Math\.random/g
const IMPORT_PATH = /(?:from|import)\s*\(?\s*'([^']+)'/g
const PURE_IMPORT = /^(?:zod|\.\/\w+\.ts|\.\.\/core\/\w+\.ts)$/

const findComments = (source: string): string[] => source.match(COMMENT_START) ?? []
const findCommentsInMarkup = (source: string): string[] => [
  ...findComments(source),
  ...(source.match(COMMENT_IN_MARKUP) ?? []),
]
const findHtmlFromText = (source: string): string[] => source.match(HTML_FROM_TEXT) ?? []
const findImpureCode = (source: string): string[] => source.match(IMPURE_CODE) ?? []
const findForbiddenImports = (source: string): string[] =>
  [...source.matchAll(IMPORT_PATH)].map(([, path = '']) => path).filter((path) => !PURE_IMPORT.test(path))

const sourceFiles = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((path) => /\.(?:tsx?|css|vue|html)$/.test(path))
  .map((path) => ({ path, source: readFileSync(`src/${path}`, 'utf8') }))

const configFiles = readdirSync('.')
  .filter((path) => path.endsWith('.config.ts'))
  .map((path) => ({ path, source: readFileSync(path, 'utf8') }))

const isMarkup = (path: string): boolean => /\.(?:vue|html)$/.test(path)
const pageFiles = sourceFiles.filter(({ path }) => path.startsWith('shell/page/') && !path.includes('.test.'))
const pureFiles = sourceFiles.filter(({ path }) => /^(?:core|cases)\//.test(path) && !path.includes('.test.'))

describe('the checks notice broken rules', () => {
  const slash = '/'

  test.each([`const a = 1 ${slash}/ why`, `${slash}* why */ const a = 1`, `{${slash}* why */}`, `const a = 1${slash}* why */`, `[1]${slash}/ why`])(
    'comment: %s',
    (source) => {
      expect(findComments(source)).not.toEqual([])
    },
  )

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
})

test.each([...sourceFiles, ...configFiles])('$path has no comments', ({ path, source }) => {
  expect(isMarkup(path) ? findCommentsInMarkup(source) : findComments(source)).toEqual([])
})

test.each(pageFiles)('$path shows emails and drafts only as text', ({ source }) => {
  expect(findHtmlFromText(source)).toEqual([])
})

test.each(pureFiles)('$path is pure', ({ source }) => {
  expect(findForbiddenImports(source)).toEqual([])
  expect(findImpureCode(source)).toEqual([])
})

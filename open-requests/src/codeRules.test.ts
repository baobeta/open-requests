import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

const COMMENT_START = /(?:^|[\s;,{}()\w\]])\/[/*]/gm
const IMPURE_CODE =
  /\basync\b|\bawait [\w.]+\(|\bPromise\b|\b(?:console|process|localStorage|window|document)\.|\b(?:fetch|setTimeout|setInterval)\(|Date\.now|new Date\(\)|Math\.random/g
const IMPORT_PATH = /(?:from|import)\s*\(?\s*'([^']+)'/g
const PURE_IMPORT = /^(?:zod|\.\/\w+\.ts|\.\.\/core\/\w+\.ts)$/

const findComments = (source: string): string[] => source.match(COMMENT_START) ?? []
const findImpureCode = (source: string): string[] => source.match(IMPURE_CODE) ?? []
const findForbiddenImports = (source: string): string[] =>
  [...source.matchAll(IMPORT_PATH)].map(([, path = '']) => path).filter((path) => !PURE_IMPORT.test(path))

const sourceFiles = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((path) => /\.(?:tsx?|css)$/.test(path))
  .map((path) => ({ path, source: readFileSync(`src/${path}`, 'utf8') }))

const pureFiles = sourceFiles.filter(({ path }) => /^(?:core|cases)\//.test(path) && !path.includes('.test.'))

describe('the checks notice broken rules', () => {
  const slash = '/'

  test.each([`const a = 1 ${slash}/ why`, `${slash}* why */ const a = 1`, `{${slash}* why */}`, `const a = 1${slash}* why */`, `[1]${slash}/ why`])(
    'comment: %s',
    (source) => {
      expect(findComments(source)).not.toEqual([])
    },
  )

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

test.each(sourceFiles)('$path has no comments', ({ source }) => {
  expect(findComments(source)).toEqual([])
})

test.each(pureFiles)('$path is pure', ({ source }) => {
  expect(findForbiddenImports(source)).toEqual([])
  expect(findImpureCode(source)).toEqual([])
})

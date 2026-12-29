import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vite-plus/test'
import { REPOSITORY } from './folders.ts'

const FROM_AN_IMAGE = /^FROM (\S+)(?: AS (\S+))?$/gm
const EXACT_VERSION = /^\S+:(?:\S*-)?\d+(?:\.\d+){1,2}(?:-[\w.]+)*$|^debian:\w+-\d{8}-slim$/

const readFromRepository = (file: string): string => readFileSync(join(REPOSITORY, file), 'utf8')

test('every image that an own image is built on has an exact version', () => {
  const found = [...readFromRepository('Dockerfile').matchAll(FROM_AN_IMAGE)]
  const ownStages = found.map(([, , stage]) => stage)
  const images = found.map(([, image = '']) => image).filter((image) => !ownStages.includes(image))
  expect(images).toContain('node:24.24.0-bookworm-slim')
  expect(images.filter((image) => !EXACT_VERSION.test(image))).toEqual([])
})

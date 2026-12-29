import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vite-plus/test'
import { REPOSITORY } from './folders.ts'
import { POSTGRES_IMAGE } from './temporaryPostgres.ts'

const FROM_AN_IMAGE = /^FROM (\S+)(?: AS (\S+))?$/gm
const IMAGE_OF_A_SERVICE = /^\s+image: (\S+)$/gm
const OWN_IMAGE = /^open-requests-[\w-]+:\$\{VERSION:-latest\}$/
const EXACT_VERSION = /^\S+:(?:\S*-)?\d+(?:\.\d+){1,2}(?:-[\w.]+)*$|^debian:\w+-\d{8}-slim$/

const readFromRepository = (file: string): string => readFileSync(join(REPOSITORY, file), 'utf8')

test('every image that an own image is built on has an exact version', () => {
  const found = [...readFromRepository('Dockerfile').matchAll(FROM_AN_IMAGE)]
  const ownStages = found.map(([, , stage]) => stage)
  const images = found.map(([, image = '']) => image).filter((image) => !ownStages.includes(image))
  expect(images).toContain('node:24.24.0-bookworm-slim')
  expect(images.filter((image) => !EXACT_VERSION.test(image))).toEqual([])
})

test('every image from outside that runs beside the page has an exact version', () => {
  const images = ['deploy/compose.yaml', 'deploy/compose.trial.yaml']
    .flatMap((file) => [...readFromRepository(file).matchAll(IMAGE_OF_A_SERVICE)])
    .map(([, image = '']) => image)
    .filter((image) => !OWN_IMAGE.test(image))
  expect(images).toContain('caddy:2.11.9-alpine')
  expect(images.filter((image) => !EXACT_VERSION.test(image))).toEqual([])
})

test('the checks use the same Postgres that a team gets', () => {
  const postgres = [...readFromRepository('deploy/compose.yaml').matchAll(IMAGE_OF_A_SERVICE)]
    .map(([, image = '']) => image)
    .filter((image) => image.startsWith('postgres:'))
  expect(new Set(postgres)).toEqual(new Set([POSTGRES_IMAGE]))
})

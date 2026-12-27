import { readdir, readFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { contentTypeOf } from '../core/localServer.ts'
import type { PageFile } from './pageServer.ts'

export const readPageFiles = async (directory: string): Promise<Map<string, PageFile>> => {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true })
  const files = entries
    .filter((entry) => entry.isFile())
    .map(async ({ parentPath, name }): Promise<[string, PageFile]> => {
      const file = join(parentPath, name)
      const path = `/${relative(directory, file).split(sep).join('/')}`
      return [path, { type: contentTypeOf(path), content: await readFile(file) }]
    })
  return new Map(await Promise.all(files))
}

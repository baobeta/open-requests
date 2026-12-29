import { fileURLToPath } from 'node:url'

export const REPOSITORY = fileURLToPath(new URL('../../..', import.meta.url))
export const STORE_PACKAGE = fileURLToPath(new URL('../../../packages/store', import.meta.url))

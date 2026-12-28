import { fileURLToPath } from 'node:url'

export const PAGE_DIRECTORY = fileURLToPath(new URL('../../web/dist', import.meta.url))

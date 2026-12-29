import { defineConfig } from 'vite-plus'

const DATABASES_AT_ONCE = 3
const LONGEST_START_OF_A_DATABASE_IN_MILLISECONDS = 30_000

export default defineConfig({
  test: { maxWorkers: DATABASES_AT_ONCE, hookTimeout: LONGEST_START_OF_A_DATABASE_IN_MILLISECONDS },
})

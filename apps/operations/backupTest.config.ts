import { defineConfig } from 'vite-plus'

const LONGEST_TEST_IN_MILLISECONDS = 120_000

export default defineConfig({
  test: {
    include: ['src/backupOnServer.check.ts'],
    testTimeout: LONGEST_TEST_IN_MILLISECONDS,
    hookTimeout: LONGEST_TEST_IN_MILLISECONDS,
  },
})

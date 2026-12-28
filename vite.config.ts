import { defineConfig } from 'vite-plus'

export default defineConfig({
  check: { fmt: false, lint: false },
  run: {
    tasks: {
      start: {
        command: 'node --env-file-if-exists=.env apps/server/src/startCommand.ts',
        dependsOn: ['@open-requests/web#build'],
        cache: false,
      },
    },
  },
})

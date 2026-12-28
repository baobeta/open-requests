import { defineConfig } from 'vite-plus'

export default defineConfig({
  check: { lint: false },
  fmt: {
    singleQuote: true,
    semi: false,
    printWidth: 120,
    sortPackageJson: false,
    ignorePatterns: ['dist/', 'pnpm-lock.yaml', 'apps/cli/results/', 'apps/cli/unseen/', '*.md'],
  },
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

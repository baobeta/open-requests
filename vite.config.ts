import { defineConfig } from 'vite-plus'

export default defineConfig({
  fmt: {
    singleQuote: true,
    semi: false,
    printWidth: 120,
    sortPackageJson: false,
    ignorePatterns: [
      'dist/',
      'pnpm-lock.yaml',
      'apps/cli/results/',
      'apps/cli/unseen/',
      'packages/store/migrations/',
      '*.md',
    ],
  },
  lint: {
    ignorePatterns: ['dist/'],
    options: { typeAware: true, typeCheck: false },
    categories: { correctness: 'error' },
    rules: { 'vite-plus/prefer-vite-plus-imports': 'error' },
  },
  staged: {
    '*': 'vp check --fix --deny-warnings',
  },
  run: {
    tasks: {
      start: {
        command: 'node --env-file-if-exists=.env apps/server/src/startCommand.ts',
        dependsOn: ['@open-requests/web#build'],
        cache: false,
      },
      worker: {
        command: 'node --env-file-if-exists=.env apps/worker/src/workerCommand.ts',
        cache: false,
      },
      migrate: {
        command: 'node --env-file-if-exists=.env packages/store/src/migrateCommand.ts',
        cache: false,
      },
      backup: {
        command: 'node --env-file-if-exists=.env apps/operations/src/backupCommand.ts',
        cache: false,
      },
      'backup-check': {
        command: 'node --env-file-if-exists=.env apps/operations/src/backupCheckCommand.ts',
        cache: false,
      },
      'after-restore': {
        command: 'node --env-file-if-exists=.env apps/operations/src/afterRestoreCommand.ts',
        cache: false,
      },
      'sign-in-trial': {
        command: 'node apps/server/src/signInTrialCommand.ts',
        dependsOn: ['@open-requests/web#build'],
        cache: false,
      },
    },
  },
})

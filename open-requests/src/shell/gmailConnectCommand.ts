import { LONGEST_SIGN_IN_IN_MINUTES } from '@open-requests/core/gmailSignIn'
import { runCommand } from './commandOutput.ts'
import { connectGmail, MILLISECONDS_PER_MINUTE } from './gmailConnection.ts'
import { createSignIn } from './googleClient.ts'
import { TOKEN_FILE } from './mailFiles.ts'

await runCommand(() =>
  connectGmail({
    environment: process.env,
    createSignIn,
    tokenFile: TOKEN_FILE,
    longestWait: LONGEST_SIGN_IN_IN_MINUTES * MILLISECONDS_PER_MINUTE,
    say: console.log,
  }),
)

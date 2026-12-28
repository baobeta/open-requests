import { LONGEST_SIGN_IN_IN_MINUTES } from '@open-requests/core/gmailSignIn'
import { runCommand } from './commandOutput.ts'
import { connectGmail, MILLISECONDS_PER_MINUTE } from '@open-requests/gmail/gmailConnection'
import { createSignIn } from '@open-requests/gmail/googleClient'
import { TOKEN_FILE } from '@open-requests/files/mailFiles'

await runCommand(() =>
  connectGmail({
    environment: process.env,
    createSignIn,
    tokenFile: TOKEN_FILE,
    longestWait: LONGEST_SIGN_IN_IN_MINUTES * MILLISECONDS_PER_MINUTE,
    say: console.log,
  }),
)

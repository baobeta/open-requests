import { LONGEST_SIGN_IN_IN_MINUTES } from './gmailSignIn.ts'

export const REFUSAL_IN_ADDRESS = 'sign-in'

export const SIGN_IN_REFUSALS = {
  'refused-by-person': 'You refused the access to Gmail. Nothing was saved',
  'no-gmail-permission':
    'Google gave no permission to read Gmail. Nothing was saved. Sign in again and allow it, because the list is made from your emails',
  'no-lasting-permission':
    'Google sent no lasting permission. Remove this tool at myaccount.google.com/permissions, then sign in again',
  'not-on-the-list':
    'This Google account is not on the list of people who may sign in. Nothing was saved. Ask the person who runs this tool',
  'address-not-verified': 'Google has not verified the address of this account. Nothing was saved',
  'identity-not-accepted': 'Google did not confirm who you are. Nothing was saved. Sign in again',
  'other-sign-in': 'This answer does not belong to a sign-in that you started here. Nothing was saved. Sign in again',
  'too-late': `The sign-in took longer than ${LONGEST_SIGN_IN_IN_MINUTES} minutes. Nothing was saved. Sign in again`,
  'google-problem': 'Google stopped the sign-in. Nothing was saved. Try again later',
  'server-problem': 'The sign-in could not be saved. Try again later',
} as const

export type SignInRefusal = keyof typeof SIGN_IN_REFUSALS

const isSignInRefusal = (code: string): code is SignInRefusal => Object.hasOwn(SIGN_IN_REFUSALS, code)

export const describeSignInRefusal = (code: string): string | null =>
  isSignInRefusal(code) ? SIGN_IN_REFUSALS[code] : null

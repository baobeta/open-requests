import { inventedPeople } from '@open-requests/core/case'
import type { GoogleClient } from '@open-requests/core/gmailSignIn'
import type { Person, Thread } from '@open-requests/core/mail'
import {
  startFakeGoogle,
  type FakeAccount,
  type FakeBehavior,
  type FakeGoogle,
  type PlaceOfFakeGoogle,
} from '@open-requests/gmail/fakeGoogle'
import type { FakeMailbox } from '@open-requests/gmail/fakeMailbox'
import { inventedMailbox } from '@open-requests/mailbox/mailbox'

const DELAY_IN_MILLISECONDS = 50
const NEW_QUESTIONS = ['When does the crane arrive?', 'Who signs the grid contract?', 'Can we meet on Friday?']
const { mia, tom, anna } = inventedPeople

const makeAccount = ({ name, address }: Person, threads: Thread[]): FakeAccount => ({
  subject: `invented-${name}`,
  address,
  threads,
})

const isAbout = ({ emails }: Thread, { address }: Person): boolean =>
  emails.some(({ from, to, cc }) => [from, ...to, ...cc].some((person) => person.address === address))

const listChoices = (threads: Thread[]): FakeBehavior['choices'] => {
  const accountOfMia = makeAccount(mia, threads)
  const threadsOfTom = threads.filter((thread) => isAbout(thread, tom))
  return [
    { label: 'Mia Berg, who is on the list', change: { account: accountOfMia } },
    { label: 'Tom Falk, who is on the list', change: { account: makeAccount(tom, threadsOfTom) } },
    { label: 'Anna Roth, who is not on the list', change: { account: makeAccount(anna, []) } },
    {
      label: 'Mia Berg, who does not allow Gmail',
      change: { account: accountOfMia, givenScopes: ['openid', 'email'] },
    },
    { label: 'Refuse everything', change: { errorAtPermission: 'access_denied' } },
  ]
}

const makeNewThread = (number: number): Thread => {
  const id = `new-email-${number}`
  const body = NEW_QUESTIONS[number % NEW_QUESTIONS.length] ?? ''
  const sentAt = new Date().toISOString()
  return {
    id,
    emails: [{ id: `${id}-1`, sentAt, from: anna, to: [mia], cc: [], subject: 'Solar park Eastfield', body }],
  }
}

const listArrivalOf = ({ addThread }: FakeMailbox): FakeBehavior['arrivals'][number] => {
  let arrivedCount = 0
  return {
    label: 'A new email for Mia Berg arrives',
    arrive: () => {
      addThread(makeNewThread(arrivedCount))
      arrivedCount += 1
    },
  }
}

export const PEOPLE_OF_THE_TRIAL = [mia.address, tom.address]

export const startTrialGoogle = async (
  client: GoogleClient,
  place: Partial<PlaceOfFakeGoogle> = {},
): Promise<FakeGoogle> => {
  const threads = await inventedMailbox.readThreads()
  const accountOfMia = makeAccount(mia, threads)
  const google = await startFakeGoogle(client, accountOfMia, place)
  google.behavior.choices = listChoices(threads)
  google.behavior.arrivals = [listArrivalOf(google.openMailbox(accountOfMia))]
  google.behavior.delayInMilliseconds = DELAY_IN_MILLISECONDS
  return google
}

import type { Email, Person, Thread } from './mail.ts'

const isInDomain = (address: string, domain: string): boolean =>
  address.toLowerCase().endsWith(`@${domain.toLowerCase()}`)

export const markColleague = (person: Person, firmDomain: string | null): Person => {
  const { isColleague: _earlierSign, ...unmarked } = person
  const isColleague = !person.isOwn && firmDomain !== null && isInDomain(person.address, firmDomain)
  return isColleague ? { ...unmarked, isColleague } : unmarked
}

const markEmail = (email: Email, firmDomain: string | null): Email => ({
  ...email,
  from: markColleague(email.from, firmDomain),
  to: email.to.map((person) => markColleague(person, firmDomain)),
  cc: email.cc.map((person) => markColleague(person, firmDomain)),
})

export const markColleaguesOfThread = (thread: Thread, firmDomain: string | null): Thread => ({
  ...thread,
  emails: thread.emails.map((email) => markEmail(email, firmDomain)),
})

export const markColleagues = (threads: Thread[], firmDomain: string | null): Thread[] =>
  threads.map((thread) => markColleaguesOfThread(thread, firmDomain))

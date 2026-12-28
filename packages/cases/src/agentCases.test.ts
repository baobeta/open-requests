import { describe, expect, test } from 'vite-plus/test'
import type { Spellings } from '@open-requests/core/agentScore'
import { INVENTED_FIRM_DOMAIN, inventedPeople } from '@open-requests/core/case'
import { markColleague } from '@open-requests/core/colleagues'
import { buildList } from '@open-requests/core/list'
import { isOutside } from '@open-requests/core/mail'
import { isMentionedIn } from '@open-requests/core/mention'
import { findRole, ROLE_NOT_KNOWN } from '@open-requests/core/roles'
import { agentCases } from './agentCases.ts'
import { demoProjects, demoToday } from './demo.ts'
import { practiceCases } from './practice.ts'
import { projectContacts, projectFiles } from './projectFiles.ts'
import { projectRoles } from './projectRoles.ts'

const FEWEST_FILES_OF_A_PROJECT = 2
const MOST_FILES_OF_A_PROJECT = 4
const FEWEST_CONTACTS_OF_A_PROJECT = 1
const MOST_CONTACTS_OF_A_PROJECT = 3

const FEWEST_AGENT_CASES = 20
const FEWEST_CASES_OF_A_NEXT_STEP = 5

const openRequests = buildList(
  practiceCases.map(({ thread, expected }) => ({ thread, answer: { outcome: 'checked', found: expected } })),
  demoProjects,
  demoToday,
).items

const filesOf = (projectName: string) => projectFiles.filter(({ project }) => project === projectName)
const contactsOf = (projectName: string) => projectContacts.filter(({ project }) => project === projectName)

describe('invented project files and contacts', () => {
  test('every file has its own id', () => {
    expect(new Set(projectFiles.map(({ id }) => id)).size).toBe(projectFiles.length)
  })

  test.each(demoProjects)('$name has a few files and somebody to ask', ({ name }) => {
    expect(filesOf(name).length).toBeGreaterThanOrEqual(FEWEST_FILES_OF_A_PROJECT)
    expect(filesOf(name).length).toBeLessThanOrEqual(MOST_FILES_OF_A_PROJECT)
    expect(contactsOf(name).length).toBeGreaterThanOrEqual(FEWEST_CONTACTS_OF_A_PROJECT)
    expect(contactsOf(name).length).toBeLessThanOrEqual(MOST_CONTACTS_OF_A_PROJECT)
  })

  test('every file and contact belongs to a known project', () => {
    const projectNames = demoProjects.map(({ name }) => name)
    expect([...projectFiles, ...projectContacts].filter(({ project }) => !projectNames.includes(project))).toEqual([])
  })

  test.each(projectFiles)('$id is older than the day of the practice list', ({ updatedAt }) => {
    expect(Date.parse(updatedAt)).toBeLessThan(demoToday.getTime())
  })

  test.each(projectContacts)('$name of $project has an invented address', ({ address }) => {
    expect(address).toMatch(/^[a-z]+@[a-z-]+\.example$/)
  })
})

const requestOf = (requestId: string) => openRequests.find(({ id }) => id === requestId)
const emailsOf = (requestId: string) =>
  practiceCases.find(({ id }) => id === requestOf(requestId)?.threadId)?.thread.emails ?? []

const readableTexts = (requestId: string): string[] => [
  ...filesOf(requestOf(requestId)?.project ?? '').map(({ text }) => text),
  ...emailsOf(requestId).map(({ body }) => body),
]

const { newsletter, ...peopleWithRole } = inventedPeople
const knownPeople = [...projectContacts, ...Object.values(peopleWithRole)]
  .map((person) => markColleague(person, INVENTED_FIRM_DOMAIN))
  .filter(isOutside)

describe('roles of the invented people', () => {
  test.each(knownPeople)('$name has a known role', (person) => {
    expect(findRole(person, projectRoles)).not.toBe(ROLE_NOT_KNOWN)
  })

  test.each(agentCases)('$requestId: the person who asked has a known role', ({ requestId }) => {
    const { emailId } = requestOf(requestId) ?? {}
    const asker = emailsOf(requestId).find(({ id }) => id === emailId)?.from
    expect(findRole(asker ?? { address: '' }, projectRoles)).not.toBe(ROLE_NOT_KNOWN)
  })

  test('every address has only one role, and the newsletter has none', () => {
    const addresses = projectRoles.map(({ address }) => address)
    expect(new Set(addresses).size).toBe(addresses.length)
    expect(addresses).not.toContain(newsletter.address)
  })
})

const missingFrom = (texts: string[], facts: Spellings[]): Spellings[] =>
  facts.filter((fact) => !texts.some((text) => isMentionedIn(text, fact)))

describe('requests with an expected next step', () => {
  test('there are enough cases, and every case has its own request', () => {
    expect(agentCases.length).toBeGreaterThanOrEqual(FEWEST_AGENT_CASES)
    expect(new Set(agentCases.map(({ requestId }) => requestId)).size).toBe(agentCases.length)
  })

  test.each(['reply', 'ask', 'person'])('the next step %s is expected often enough', (nextStep) => {
    const matches = agentCases.filter(({ expectedNextStep }) => expectedNextStep === nextStep)
    expect(matches.length).toBeGreaterThanOrEqual(FEWEST_CASES_OF_A_NEXT_STEP)
  })

  test.each(demoProjects)('$name has a case', ({ name }) => {
    expect(agentCases.some(({ requestId }) => requestOf(requestId)?.project === name)).toBe(true)
  })

  test.each(agentCases)('$requestId is an open request', ({ requestId }) => {
    expect(requestOf(requestId)).toBeDefined()
  })

  test.each(agentCases)('$requestId: every fact and trap can be read in the project', (agentCase) => {
    const texts = readableTexts(agentCase.requestId)
    expect(missingFrom(texts, [...agentCase.mustMention, ...agentCase.mustNotMention])).toEqual([])
  })

  test.each(agentCases)('$requestId: no text of the project gives a false answer', ({ requestId, falseAnswers }) => {
    expect(
      falseAnswers.filter((answer) => readableTexts(requestId).some((text) => isMentionedIn(text, answer))),
    ).toEqual([])
  })

  test.each(agentCases)('$requestId: only a reply needs facts', ({ expectedNextStep, mustMention }) => {
    expect(mustMention.length > 0).toBe(expectedNextStep === 'reply')
  })

  test.each(agentCases)('$requestId: a fact is never a trap', ({ mustMention, mustNotMention }) => {
    const traps = mustNotMention.flat()
    expect(
      mustMention
        .flat()
        .filter((fact) => isMentionedIn(fact, traps) || traps.some((trap) => isMentionedIn(trap, [fact]))),
    ).toEqual([])
  })

  test.each(agentCases)(
    '$requestId: a contact of the project is named exactly when somebody must be asked',
    ({ requestId, expectedNextStep, addressToAsk }) => {
      const request = requestOf(requestId)
      const possibleAddresses = contactsOf(request?.project ?? '')
        .filter(({ name }) => name !== request?.askedBy)
        .map(({ address }) => address)
      expect(addressToAsk !== null && possibleAddresses.includes(addressToAsk)).toBe(expectedNextStep === 'ask')
      expect(addressToAsk === null).toBe(expectedNextStep !== 'ask')
    },
  )
})

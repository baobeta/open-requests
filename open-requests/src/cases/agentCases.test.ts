import { describe, expect, test } from 'vitest'
import { demoProjects, demoToday } from './demo.ts'
import { projectContacts, projectFiles } from './projectFiles.ts'

const FEWEST_FILES_OF_A_PROJECT = 2
const MOST_FILES_OF_A_PROJECT = 4
const FEWEST_CONTACTS_OF_A_PROJECT = 1
const MOST_CONTACTS_OF_A_PROJECT = 3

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

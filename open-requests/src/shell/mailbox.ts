import { demoProjects, demoToday } from '../cases/demo.ts'
import type { Project } from '../core/list.ts'
import type { Thread } from '../core/mail.ts'
import { readCaseSet } from './caseSets.ts'

export type Mailbox = {
  name: string
  projects: Project[]
  readNow: () => Date
  readThreads: () => Promise<Thread[]>
}

export const inventedMailbox: Mailbox = {
  name: 'invented emails',
  projects: demoProjects,
  readNow: () => demoToday,
  readThreads: async () => readCaseSet('practice').map(({ thread }) => thread),
}

import { demoProjects, demoToday } from '../cases/demo.ts'
import { projectContacts, projectFiles } from '../cases/projectFiles.ts'
import { projectRoles } from '../cases/projectRoles.ts'
import type { Project } from '../core/list.ts'
import type { Thread } from '../core/mail.ts'
import type { Contact, ProjectFile } from '../core/projectFiles.ts'
import type { PersonRole } from '../core/roles.ts'
import { readCaseSet } from './caseSets.ts'

export type Mailbox = {
  name: string
  isOwnMail?: boolean
  projects: Project[]
  files: ProjectFile[]
  contacts: Contact[]
  roles: PersonRole[]
  readNow: () => Date
  readThreads: () => Promise<Thread[]>
}

export const inventedMailbox: Mailbox = {
  name: 'invented emails',
  projects: demoProjects,
  files: projectFiles,
  contacts: projectContacts,
  roles: projectRoles,
  readNow: () => demoToday,
  readThreads: async () => readCaseSet('practice').map(({ thread }) => thread),
}

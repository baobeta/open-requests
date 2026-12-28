import { demoProjects, demoToday } from '../cases/demo.ts'
import { projectContacts, projectFiles } from '../cases/projectFiles.ts'
import { projectRoles } from '../cases/projectRoles.ts'
import type { Project } from '@open-requests/core/list'
import type { Thread } from '@open-requests/core/mail'
import type { Contact, ProjectFile } from '@open-requests/core/projectFiles'
import type { PersonRole } from '@open-requests/core/roles'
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

import { demoProjects, demoToday } from '@open-requests/cases/demo'
import { projectContacts, projectFiles } from '@open-requests/cases/projectFiles'
import { projectRoles } from '@open-requests/cases/projectRoles'
import type { Failure } from '@open-requests/core/commandResult'
import type { Project } from '@open-requests/core/list'
import type { Thread } from '@open-requests/core/mail'
import { GMAIL_NEEDS_SIGN_IN, type MailboxKind } from '@open-requests/core/mailboxChoice'
import type { OwnMail } from '@open-requests/core/pageList'
import type { Contact, ProjectFile } from '@open-requests/core/projectFiles'
import type { PersonRole } from '@open-requests/core/roles'
import { readCaseSet } from './caseSets.ts'

export type Mailbox = {
  name: string
  ownMail?: OwnMail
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

export const openMailbox = (kind: MailboxKind): { outcome: 'opened'; mailbox: Mailbox } | Failure =>
  kind === 'invented' ? { outcome: 'opened', mailbox: inventedMailbox } : GMAIL_NEEDS_SIGN_IN

import { describeUnknownRequest, findPersonWhoAsked, type Draft, type DraftContext } from './draft.ts'
import { UNSORTED, type ListItem } from './list.ts'
import { isOutside, type Email, type Person, type Thread } from './mail.ts'
import { contactsOf, searchProjectFiles, type Contact, type ProjectFile } from './projectFiles.ts'
import { ignoringSpacesAndCapitals } from './questions.ts'
import { findRole, type FoundRole, type PersonRole } from './roles.ts'
import { describeBrokenDrafts, type SavedDraft, type SavedDrafts } from './savedDrafts.ts'

export type RequestMaterial = {
  items: ListItem[]
  threads: Thread[]
  files: ProjectFile[]
  contacts: Contact[]
  roles: PersonRole[]
}

export type ToolResult =
  | { outcome: 'found'; content: Record<string, unknown> }
  | { outcome: 'failed'; reasons: string[] }

const PROJECT_NOT_KNOWN =
  'The project of this request is not known, so it has no files and no contacts. Only the thread can have the answer'

const found = (content: Record<string, unknown>, notes: string[] = []): ToolResult => ({
  outcome: 'found',
  content: notes.length === 0 ? content : { ...content, note: notes.join('. ') },
})

const unknownRequest = (requestId: string): ToolResult => ({
  outcome: 'failed',
  reasons: [describeUnknownRequest(requestId)],
})

export const findDraftContext = (
  { items, threads, files, contacts, roles }: RequestMaterial,
  requestId: string,
): DraftContext => {
  const request = items.find(({ id }) => id === requestId)
  return { request, thread: threads.find(({ id }) => id === request?.threadId), files, contacts, roles }
}

export const isInProject = ({ project }: ListItem, chosenProject: string | undefined): boolean =>
  chosenProject === undefined || ignoringSpacesAndCapitals(project) === ignoringSpacesAndCapitals(chosenProject)

const describeListedRequest = (
  { id, project, askedBy, quote, daysWaiting, needsPersonToCheck }: ListItem,
  savedDrafts: SavedDrafts,
) => ({
  requestId: id,
  project,
  askedBy,
  question: quote,
  daysWaiting,
  needsPersonToCheck,
  hasDraft: savedDrafts.outcome === 'read' ? savedDrafts.drafts.some(({ requestId }) => requestId === id) : null,
})

export const describeOpenRequests = (
  { items }: RequestMaterial,
  savedDrafts: SavedDrafts,
  chosenProject?: string,
): ToolResult => {
  const chosenItems = items.filter((item) => isInProject(item, chosenProject))
  const projects = [...new Set(items.map(({ project }) => project))].join(', ')
  return found({ requests: chosenItems.map((item) => describeListedRequest(item, savedDrafts)) }, [
    ...(chosenItems.length === 0 && items.length > 0
      ? [`"${chosenProject}" has no open requests. Projects with open requests: ${projects}`]
      : []),
    ...(savedDrafts.outcome === 'broken'
      ? [`It is not known which requests have a draft. ${describeBrokenDrafts(savedDrafts.reason)}`]
      : []),
  ])
}

const describePerson = (person: Person, roles: PersonRole[]): Person & { role: FoundRole } => ({
  name: person.name,
  address: person.address,
  role: findRole(person, roles),
})

const describeEmail = ({ id, sentAt, from, to, cc, subject, body }: Email, roles: PersonRole[]) => ({
  emailId: id,
  sentAt,
  from: describePerson(from, roles),
  isFromFirm: !isOutside(from),
  to: to.map((person) => describePerson(person, roles)),
  cc: cc.map((person) => describePerson(person, roles)),
  subject,
  body,
})

export const describeRequest = (material: RequestMaterial, requestId: string): ToolResult => {
  const { request, thread, contacts, roles } = findDraftContext(material, requestId)
  if (!request) return unknownRequest(requestId)
  const { project, emailId, quote, daysWaiting, needsPersonToCheck } = request
  const asker = findPersonWhoAsked(request, thread)
  return found(
    {
      request: {
        requestId,
        project,
        askedBy: asker ? describePerson(asker, roles) : null,
        askedInEmail: emailId,
        question: quote,
        daysWaiting,
        needsPersonToCheck,
      },
      thread: thread?.emails.map((email) => describeEmail(email, roles)) ?? [],
      contacts: contactsOf(contacts, project).map((contact) => ({
        ...describePerson(contact, roles),
        provides: contact.provides,
      })),
    },
    project === UNSORTED ? [PROJECT_NOT_KNOWN] : [],
  )
}

export const describeFoundFiles = (material: RequestMaterial, requestId: string, words: string): ToolResult => {
  const { request } = findDraftContext(material, requestId)
  if (!request) return unknownRequest(requestId)
  if (request.project === UNSORTED) return found({ files: [] }, [PROJECT_NOT_KNOWN])
  const files = searchProjectFiles(material.files, request.project, words)
  return found(
    { files: files.map(({ id, title, updatedAt, text }) => ({ fileId: id, title, updatedAt, text })) },
    files.length === 0 ? [`No file of ${request.project} has these words. Try other words, also in English`] : [],
  )
}

export const describeDraftResult = ({ requestId, nextStep }: Draft, saved: SavedDraft): ToolResult =>
  saved.outcome === 'saved'
    ? found({ savedDraftFor: requestId, nextStep }, ['Nothing was sent. The project manager reads the draft first'])
    : { outcome: 'failed', reasons: [`The draft was not saved. ${saved.reason}`] }

import type { Draft } from './draft.ts'
import type { ListItem } from './list.ts'
import { ignoringSpacesAndCapitals } from './questions.ts'

export type RequestWish = { project?: string | undefined; request?: string | undefined; limit: number; again: boolean }

export type RequestChoice =
  | { outcome: 'chosen'; requests: ListItem[]; withDraftCount: number }
  | { outcome: 'failed'; reason: string }

const isInProject = ({ project }: ListItem, wishedProject: string | undefined): boolean =>
  wishedProject === undefined || ignoringSpacesAndCapitals(project) === ignoringSpacesAndCapitals(wishedProject)

const isWishedRequest = ({ id, emailId }: ListItem, wishedRequest: string | undefined): boolean =>
  wishedRequest === undefined || id === wishedRequest || emailId === wishedRequest

const describeNoMatch = (items: ListItem[], { project, request }: RequestWish): string => {
  const place = project === undefined ? '' : ` in "${project}"`
  const projects = [...new Set(items.map((item) => item.project))].join(', ')
  return request === undefined
    ? `There are no open requests${place}. Projects with open requests: ${projects || 'none'}`
    : `There is no open request "${request}"${place}`
}

export const chooseRequests = (items: ListItem[], drafts: Draft[], wish: RequestWish): RequestChoice => {
  const matches = items.filter((item) => isInProject(item, wish.project) && isWishedRequest(item, wish.request))
  if (matches.length === 0) return { outcome: 'failed', reason: describeNoMatch(items, wish) }
  const hasDraft = ({ id }: ListItem): boolean => drafts.some(({ requestId }) => requestId === id)
  return {
    outcome: 'chosen',
    requests: matches
      .filter((item) => wish.again || !hasDraft(item))
      .toSorted((first, second) => second.daysWaiting - first.daysWaiting)
      .slice(0, wish.limit),
    withDraftCount: matches.filter(hasDraft).length,
  }
}

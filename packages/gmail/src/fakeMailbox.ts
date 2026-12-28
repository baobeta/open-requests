import { isSameAddress } from '@open-requests/core/addresses'
import type { Email, Person, Thread } from '@open-requests/core/mail'

export type FakeAccount = { subject: string; address: string; threads: Thread[] }

export type FakeAnswer = { status: number; body: unknown }

export type FakeMailbox = {
  addThread: (thread: Thread, labels?: string[]) => void
  addEmail: (threadId: string, email: Email, labels?: string[]) => void
  changeLabels: (threadId: string, change: { added?: string[]; removed?: string[] }) => void
  removeThread: (threadId: string) => void
  forgetHistory: () => void
  answer: (path: string, query: Record<string, string>) => FakeAnswer
}

type FakeMessage = { id: string; threadId: string; labelIds: string[] }
type FakeChange = Record<string, { message: FakeMessage; labelIds?: string[] }[]>
type FakeRecord = { id: string } & FakeChange

const LABELS_OF_THE_OWNER = [
  { id: 'Label_1', name: 'Clients' },
  { id: 'Label_2', name: 'Projects' },
]
const EVERY_LABEL = LABELS_OF_THE_OWNER.map(({ name }) => name)
const LABELS_OF_GMAIL = ['INBOX', 'SENT', 'UNREAD', 'STARRED', 'TRASH', 'SPAM'].map((name) => ({ id: name, name }))
const LABELS_THAT_HIDE = ['TRASH', 'SPAM']
const FIRST_HISTORY_ID = 1000
const STEP_BETWEEN_HISTORY_IDS = 7
const USUAL_CHANGES_PER_PAGE = 100
const LABEL_IN_QUERY = /label:"([^"]+)"/
const START_OF_THREAD_PATH = '/threads/'

export const answerWith = (body: unknown, status = 200): FakeAnswer => ({ status, body })
export const refuseWith = (error: string, status = 400): FakeAnswer => answerWith({ error }, status)

const findLabelId = (name: string): string => LABELS_OF_THE_OWNER.find((label) => label.name === name)?.id ?? name

const writePeople = (people: Person[]): string => people.map(({ name, address }) => `"${name}" <${address}>`).join(', ')

const takePage = <Entry>(entries: Entry[], pageToken: string | undefined, length: number) => {
  const start = Number(pageToken ?? 0)
  const end = start + length
  return { page: entries.slice(start, end), nextPageToken: end < entries.length ? String(end) : undefined }
}

export const createFakeMailbox = ({ address, threads }: FakeAccount): FakeMailbox => {
  const labelIdsOfEmails = new Map<string, string[]>()
  const records: FakeRecord[] = []
  let historyId = FIRST_HISTORY_ID
  let oldestKnownId = FIRST_HISTORY_ID

  const readLabelIds = ({ id, from }: Email): string[] =>
    labelIdsOfEmails.get(id) ?? [
      isSameAddress(from.address, address) ? 'SENT' : 'INBOX',
      ...EVERY_LABEL.map(findLabelId),
    ]

  const describeEmail = (threadId: string, email: Email): FakeMessage => ({
    id: email.id,
    threadId,
    labelIds: readLabelIds(email),
  })

  const note = (change: FakeChange): void => {
    historyId += STEP_BETWEEN_HISTORY_IDS
    records.push({ id: String(historyId), ...change } as FakeRecord)
  }

  const findThread = (threadId: string): Thread => {
    const thread = threads.find(({ id }) => id === threadId)
    if (thread === undefined) throw new Error('The invented mailbox has no such thread')
    return thread
  }

  const putFirst = (thread: Thread): void => {
    const others = threads.filter(({ id }) => id !== thread.id)
    threads.splice(0, threads.length, thread, ...others)
  }

  const labelEmail = (email: Email, labels: string[]): void => {
    const [systemLabel = 'INBOX'] = readLabelIds(email)
    labelIdsOfEmails.set(email.id, [systemLabel, ...labels.map(findLabelId)])
  }

  const hasLabel = ({ emails }: Thread, wantedId: string | null): boolean =>
    emails.map(readLabelIds).some((labelIds) => {
      const isHidden = LABELS_THAT_HIDE.some((id) => labelIds.includes(id))
      return !isHidden && (wantedId === null || labelIds.includes(wantedId))
    })

  const writeMessage = (threadId: string, email: Email) => ({
    ...describeEmail(threadId, email),
    internalDate: String(Date.parse(email.sentAt)),
    payload: {
      mimeType: 'text/plain',
      headers: [
        { name: 'From', value: writePeople([email.from]) },
        { name: 'To', value: writePeople(email.to) },
        { name: 'Cc', value: writePeople(email.cc) },
        { name: 'Subject', value: email.subject },
      ],
      body: { data: Buffer.from(email.body).toString('base64url') },
    },
  })

  const listThreads = ({ q = '', pageToken, maxResults }: Record<string, string>): FakeAnswer => {
    const [, label] = LABEL_IN_QUERY.exec(q) ?? []
    const found = threads.filter((thread) => hasLabel(thread, label === undefined ? null : findLabelId(label)))
    const { page, nextPageToken } = takePage(found, pageToken, Number(maxResults ?? found.length))
    return answerWith({ threads: page.map(({ id }) => ({ id })), nextPageToken })
  }

  const listHistory = ({ startHistoryId, pageToken, maxResults }: Record<string, string>): FakeAnswer => {
    const start = Number(startHistoryId)
    if (!(start >= oldestKnownId)) return refuseWith('notFound', 404)
    const newer = records.filter(({ id }) => Number(id) > start)
    const { page, nextPageToken } = takePage(newer, pageToken, Number(maxResults ?? USUAL_CHANGES_PER_PAGE))
    return answerWith({
      ...(page.length > 0 && { history: page }),
      historyId: String(historyId),
      nextPageToken,
    })
  }

  const readThread = (path: string): FakeAnswer => {
    const thread = threads.find(({ id }) => path === `${START_OF_THREAD_PATH}${encodeURIComponent(id)}`)
    return thread
      ? answerWith({ id: thread.id, messages: thread.emails.map((email) => writeMessage(thread.id, email)) })
      : refuseWith('notFound', 404)
  }

  return {
    addThread: (thread, labels = EVERY_LABEL) => {
      putFirst(thread)
      for (const email of thread.emails) labelEmail(email, labels)
      note({ messagesAdded: thread.emails.map((email) => ({ message: describeEmail(thread.id, email) })) })
    },
    addEmail: (threadId, email, labels = EVERY_LABEL) => {
      const thread = findThread(threadId)
      putFirst({ ...thread, emails: [...thread.emails, email] })
      labelEmail(email, labels)
      note({ messagesAdded: [{ message: describeEmail(threadId, email) }] })
    },
    changeLabels: (threadId, { added = [], removed = [] }) => {
      const { emails } = findThread(threadId)
      const [addedIds, removedIds] = [added.map(findLabelId), removed.map(findLabelId)]
      for (const email of emails) {
        const kept = readLabelIds(email).filter((id) => !removedIds.includes(id))
        labelIdsOfEmails.set(email.id, [...new Set([...kept, ...addedIds])])
      }
      const describeChange = (labelIds: string[]) =>
        emails.map((email) => ({ labelIds, message: describeEmail(threadId, email) }))
      note({
        ...(addedIds.length > 0 && { labelsAdded: describeChange(addedIds) }),
        ...(removedIds.length > 0 && { labelsRemoved: describeChange(removedIds) }),
      })
    },
    removeThread: (threadId) => {
      const { emails } = findThread(threadId)
      note({ messagesDeleted: emails.map((email) => ({ message: describeEmail(threadId, email) })) })
      threads.splice(0, threads.length, ...threads.filter(({ id }) => id !== threadId))
    },
    forgetHistory: () => {
      historyId += STEP_BETWEEN_HISTORY_IDS
      oldestKnownId = historyId
      records.length = 0
    },
    answer: (path, query) => {
      switch (path) {
        case '/profile':
          return answerWith({ emailAddress: address, historyId: String(historyId) })
        case '/labels':
          return answerWith({ labels: [...LABELS_OF_GMAIL, ...LABELS_OF_THE_OWNER] })
        case '/history':
          return listHistory(query)
        case '/threads':
          return listThreads(query)
        default:
          return readThread(path)
      }
    },
  }
}

import { and, eq, inArray, sql } from 'drizzle-orm'
import type { Thread } from '@open-requests/core/mail'
import {
  findOldThreadIds,
  forgetThreads,
  sortOutUnlisted,
  type KeepRule,
  type KeptThread,
} from '@open-requests/core/oldEmails'
import { findOwnerOfMailbox, readFetchOfPerson, type FetchOfPerson } from '@open-requests/core/people'
import { chooseThreadsToSave } from '@open-requests/core/threadChecks'
import { hashThread } from './hashes.ts'
import type { Queries } from './openDatabase.ts'
import { gmailConnection, person, thread } from './tables.ts'

const byId = (first: Thread, second: Thread): number => Number(first.id > second.id) - Number(first.id < second.id)

export const keepOwner = async (transaction: Queries, personId: string): Promise<boolean> => {
  const found = await transaction
    .select({ personId: person.personId })
    .from(person)
    .where(eq(person.personId, personId))
    .for('key share')
  return found.length > 0
}

export const selectThreads = (queries: Queries, mailboxId: string) =>
  queries
    .select({ thread: thread.content, contentHash: thread.contentHash, fetchedAt: thread.fetchedAt })
    .from(thread)
    .where(eq(thread.mailboxId, mailboxId))

export const writeThreads = async (
  transaction: Queries,
  mailboxId: string,
  threads: Thread[],
  fetchedAt: string,
): Promise<void> => {
  const hashedThreads = threads.toSorted(byId).map((content) => ({ thread: content, contentHash: hashThread(content) }))
  const storedRows = await selectThreads(transaction, mailboxId)
  for (const { thread: content, contentHash } of chooseThreadsToSave(hashedThreads, storedRows)) {
    const entry = { contentHash, content, fetchedAt: new Date(fetchedAt) }
    await transaction
      .insert(thread)
      .values({ mailboxId, threadId: content.id, ...entry })
      .onConflictDoUpdate({ target: [thread.mailboxId, thread.threadId], set: entry })
  }
}

export const writeLastEmailTimes = async (
  transaction: Queries,
  mailboxId: string,
  lastEmailAtOf: Record<string, string>,
): Promise<void> => {
  for (const [threadId, lastEmailAt] of Object.entries(lastEmailAtOf)) {
    const time = new Date(lastEmailAt)
    await transaction
      .update(thread)
      .set({ lastEmailAt: time })
      .where(
        and(
          eq(thread.mailboxId, mailboxId),
          eq(thread.threadId, threadId),
          sql`${thread.lastEmailAt} is distinct from ${sql.param(time, thread.lastEmailAt)}`,
        ),
      )
  }
}

const connectionOf = (mailboxId: string) => eq(gmailConnection.personId, findOwnerOfMailbox(mailboxId) ?? '')

const readKeptThreads = async (transaction: Queries, mailboxId: string): Promise<KeptThread[]> => {
  const rows = await transaction
    .select({
      threadId: thread.threadId,
      content: thread.content,
      fetchedAt: thread.fetchedAt,
      lastEmailAt: thread.lastEmailAt,
    })
    .from(thread)
    .where(eq(thread.mailboxId, mailboxId))
    .orderBy(thread.threadId)
  return rows.map(({ fetchedAt, lastEmailAt, ...row }) => ({
    ...row,
    fetchedAt: fetchedAt.toISOString(),
    lastEmailAt: lastEmailAt?.toISOString() ?? null,
  }))
}

const removeThreads = async (transaction: Queries, mailboxId: string, threadIds: string[]): Promise<number> => {
  const removed = await transaction
    .delete(thread)
    .where(and(eq(thread.mailboxId, mailboxId), inArray(thread.threadId, threadIds)))
    .returning({ threadId: thread.threadId })
  return removed.length
}

export const removeUnlistedThreads = async (
  transaction: Queries,
  mailboxId: string,
  before: FetchOfPerson | null,
  fetched: FetchOfPerson,
): Promise<FetchOfPerson> => {
  const { removedIds, lastFetch } = sortOutUnlisted(await readKeptThreads(transaction, mailboxId), before, fetched)
  await removeThreads(transaction, mailboxId, removedIds)
  return lastFetch
}

const removeOldThreadsOf = async (transaction: Queries, mailboxId: string, rule: KeepRule): Promise<number> => {
  const [connection] = await transaction
    .select({ lastFetch: gmailConnection.lastFetch })
    .from(gmailConnection)
    .where(connectionOf(mailboxId))
    .for('update')
  const oldIds = findOldThreadIds(await readKeptThreads(transaction, mailboxId), rule)
  if (oldIds.length === 0) return 0
  const removedCount = await removeThreads(transaction, mailboxId, oldIds)
  const lastFetch = readFetchOfPerson(connection?.lastFetch)
  if (lastFetch !== null)
    await transaction
      .update(gmailConnection)
      .set({ lastFetch: forgetThreads(lastFetch, oldIds) })
      .where(connectionOf(mailboxId))
  return removedCount
}

export const removeOldThreads = async (queries: Queries, rule: KeepRule): Promise<number> => {
  const mailboxes = await queries.selectDistinct({ mailboxId: thread.mailboxId }).from(thread)
  let count = 0
  for (const { mailboxId } of mailboxes) {
    if (findOwnerOfMailbox(mailboxId) === null) continue
    count += await queries.transaction((transaction) => removeOldThreadsOf(transaction, mailboxId, rule))
  }
  return count
}

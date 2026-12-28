import { and, eq, notInArray } from 'drizzle-orm'
import type { Thread } from '@open-requests/core/mail'
import { chooseThreadsToSave } from '@open-requests/core/threadChecks'
import { hashThread } from './hashes.ts'
import type { Queries } from './openDatabase.ts'
import { person, thread } from './tables.ts'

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

export const removeOtherThreads = async (
  transaction: Queries,
  mailboxId: string,
  threadIds: string[],
): Promise<void> => {
  await transaction.delete(thread).where(and(eq(thread.mailboxId, mailboxId), notInArray(thread.threadId, threadIds)))
}

import { randomBytes, randomUUID } from 'node:crypto'
import { and, eq, sql } from 'drizzle-orm'
import { pgSchema, text } from 'drizzle-orm/pg-core'
import { afterAll, beforeEach, describe, expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from '@open-requests/core/case'
import type { Draft } from '@open-requests/core/draft'
import type { MarkChange } from '@open-requests/core/markChange'
import type { Mark } from '@open-requests/core/marks'
import type { StoredCheck } from '@open-requests/core/threadChecks'
import { hashQuestion, hashThread } from './hashes.ts'
import type { Database, OpenedDatabase, Queries } from './openDatabase.ts'
import { createStore } from './postgresStore.ts'
import type { Store } from './store.ts'
import { draft as draftTable, mark as markTable, thread as threadTable, threadCheck as checkTable } from './tables.ts'

const LONGEST_TEST_IN_MILLISECONDS = 60_000
const LONG_QUESTION_LENGTH = 5000
const THREADS_AT_ONCE = 100
const PEOPLE_AT_ONCE = 8
const ROUNDS_OF_A_RACE = 20
const EARLIER = '2026-11-12T09:00:00.000Z'
const LATER = '2026-11-12T09:05:00.000Z'
const REFUSED_BY_A_CHECK = '23514'
const REFUSED_WITHOUT_ITS_THREAD = '23503'
const FINDER = 'claude-invented@1'

const listedTables = pgSchema('information_schema').table('tables', {
  schema: text('table_schema').notNull(),
  name: text('table_name').notNull(),
})

const { mia, anna } = inventedPeople
const question = { day: '2026-11-02', from: anna, to: [mia], body: 'When is the visit? It’s 23,000 €' }
const reply = { day: '2026-11-03', from: { ...mia, isOwn: true }, to: [anna], body: 'On Monday.' }
const { thread: visit } = makeCase('a', 'direct', 'Visit', [question])
const { thread: answeredVisit } = makeCase('a', 'answered', 'Visit', [question, reply])
const { thread: fence } = makeCase('b', 'direct', 'Fence', [question])

const check: StoredCheck = {
  threadId: 'a',
  finder: FINDER,
  contentHash: hashThread(visit),
  result: { outcome: 'checked', found: [{ emailId: 'a-1', quote: 'When is the visit?', status: 'open' }] },
  checkedAt: EARLIER,
}

const answer = (change: Partial<MarkChange> = {}): MarkChange => ({
  questionId: 'a-1 when is the visit?',
  mark: { kind: 'answered' },
  seenVersion: 0,
  changedAt: EARLIER,
  ...change,
})

const makeDraft = (requestId: string, reason = 'It needs a decision'): Draft => ({
  requestId,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason,
})

type DatabasesOfTwoPrograms = { database: Database; databaseOfOther: Database }

export const testStore = (name: string, openDatabases: () => DatabasesOfTwoPrograms): void => {
  describe(name, { timeout: LONGEST_TEST_IN_MILLISECONDS }, () => {
    const { database, databaseOfOther } = openDatabases()
    let mailboxId = ''
    let store: Store
    let storeOfOther: Store
    beforeEach(() => {
      mailboxId = randomUUID()
      store = createStore(database, mailboxId)
      storeOfOther = createStore(databaseOfOther, mailboxId)
    })
    afterAll(() => Promise.all([...new Set([database, databaseOfOther])].map((opened) => opened.close())))

    const askDatabase = async <Answer>(
      ask: (queries: Queries, migrate: OpenedDatabase['migrate']) => Promise<Answer>,
    ): Promise<Answer> => {
      const opened = await database.open()
      if (opened.outcome === 'failed') throw new Error(opened.reason)
      try {
        return await ask(opened.queries, opened.migrate)
      } finally {
        await opened.release()
      }
    }

    test('has every table once, also after the migrations ran twice', async () => {
      const tables = await askDatabase(async (queries, migrate) => {
        await migrate()
        return queries.select().from(listedTables).where(eq(listedTables.schema, 'public'))
      })
      expect(tables.map((table) => table.name).toSorted()).toEqual([
        'draft',
        'gmail_connection',
        'job',
        'mark',
        'person',
        'session',
        'sign_in_attempt',
        'spending',
        'spending_of_everybody',
        'thread',
        'thread_check',
      ])
    })

    test('keeps no column about Gmail that nobody uses', async () => {
      const found = await askDatabase(async (queries) =>
        queries.execute(
          sql`select column_name as name from information_schema.columns where table_name = 'gmail_connection'`,
        ),
      )
      const { rows } = found as unknown as { rows: { name: string }[] }
      expect(rows.map(({ name: column }) => column).toSorted()).toEqual([
        'full_fetch_at',
        'granted_at',
        'history_id',
        'last_fetch',
        'needs_sign_in',
        'person_id',
        'sealed_token',
      ])
    })

    test('a new mailbox has no marks', async () => {
      expect(await store.readMarks()).toEqual({ outcome: 'read', marks: {} })
    })

    test.each<Mark>([
      { kind: 'answered' },
      { kind: 'waiting', on: 'Tom Falk' },
      { kind: 'not-a-question' },
      { kind: 'no-reply-needed' },
    ])('a mark is read back as it was saved: %o', async (mark) => {
      const change = answer({ mark })
      const saved = { mark, version: 1, changedAt: EARLIER }
      expect(await store.changeMark(change)).toEqual({ outcome: 'saved', saved })
      expect(await store.readMarks()).toEqual({ outcome: 'read', marks: { [change.questionId]: saved } })
    })

    test('a very long question can be marked and can have a draft', async () => {
      const questionId = `a-1 ${randomBytes(LONG_QUESTION_LENGTH / 2).toString('hex')}`
      const saved = { mark: { kind: 'answered' }, version: 1, changedAt: EARLIER }
      expect(await store.changeMark(answer({ questionId }))).toEqual({ outcome: 'saved', saved })
      expect(await store.readMarks()).toEqual({ outcome: 'read', marks: { [questionId]: saved } })
      expect(await store.saveDraft(makeDraft(questionId), EARLIER)).toEqual({ outcome: 'saved' })
      expect(await store.readDrafts()).toEqual({ outcome: 'read', drafts: [makeDraft(questionId)] })
    })

    test('a mark can be changed and taken back by somebody who saw the latest one', async () => {
      const { questionId } = answer()
      await store.changeMark(answer())
      await store.changeMark(answer({ mark: { kind: 'waiting', on: 'Tom Falk' }, seenVersion: 1, changedAt: LATER }))
      const putBack = { mark: null, version: 3, changedAt: LATER }
      expect(await store.changeMark(answer({ mark: null, seenVersion: 2, changedAt: LATER }))).toEqual({
        outcome: 'saved',
        saved: putBack,
      })
      expect(await store.readMarks()).toEqual({ outcome: 'read', marks: { [questionId]: putBack } })
    })

    test('somebody who saw an old mark gets the saved one, and changes nothing', async () => {
      const saved = { mark: { kind: 'answered' }, version: 1, changedAt: EARLIER }
      await store.changeMark(answer())
      const late = answer({ mark: { kind: 'not-a-question' }, changedAt: LATER })
      expect(await store.changeMark(late)).toEqual({ outcome: 'conflict', saved })
      expect(await store.changeMark({ ...late, mark: null })).toEqual({ outcome: 'conflict', saved })
      expect(await store.readMarks()).toEqual({ outcome: 'read', marks: { [late.questionId]: saved } })
    })

    test.each([0, 1])(
      'of many people who saw version %i at the same time, only the first one wins',
      async (seenVersion) => {
        const { questionId } = answer()
        if (seenVersion === 1) await store.changeMark(answer({ mark: { kind: 'no-reply-needed' } }))
        const outcomes = await Promise.all(
          Array.from({ length: PEOPLE_AT_ONCE }, (_, index) =>
            (index % 2 === 0 ? store : storeOfOther).changeMark(
              answer({ mark: { kind: 'waiting', on: `Person ${index}` }, seenVersion }),
            ),
          ),
        )
        const winners = outcomes.filter(({ outcome }) => outcome === 'saved')
        expect(winners).toHaveLength(1)
        const [winner] = winners
        if (winner?.outcome !== 'saved') throw new Error('No mark was saved')
        const { saved } = winner
        expect(saved.version).toBe(seenVersion + 1)
        expect(outcomes.filter((outcome) => outcome !== winner)).toEqual(
          Array.from({ length: PEOPLE_AT_ONCE - 1 }, () => ({ outcome: 'conflict', saved })),
        )
        expect(await store.readMarks()).toEqual({ outcome: 'read', marks: { [questionId]: saved } })
      },
    )

    test('a question that nobody marked is not listed after a refused change', async () => {
      expect(await store.changeMark(answer({ seenVersion: 4 }))).toMatchObject({ outcome: 'conflict' })
      expect(await store.readMarks()).toEqual({ outcome: 'read', marks: {} })
    })

    test('the name of a person is saved without extra spaces, and the answer says the same', async () => {
      const saved = { mark: { kind: 'waiting', on: 'Tom Falk' }, version: 1, changedAt: EARLIER }
      const change = answer({ mark: { kind: 'waiting', on: '  Tom Falk ' } })
      expect(await store.changeMark(change)).toEqual({ outcome: 'saved', saved })
      expect(await store.readMarks()).toEqual({ outcome: 'read', marks: { [change.questionId]: saved } })
    })

    test('waiting on nobody is refused', async () => {
      expect(await store.changeMark(answer({ mark: { kind: 'waiting', on: '' } }))).toMatchObject({ outcome: 'failed' })
      expect(await store.readMarks()).toEqual({ outcome: 'read', marks: {} })
    })

    test.each([
      ['an unknown kind', 'deleted', null],
      ['waiting without a name', 'waiting', null],
      ['a name without waiting', 'answered', 'Tom Falk'],
    ])('the database itself refuses %s', async (_name, kind, waitingOn) => {
      const row = {
        mailboxId,
        questionKey: hashQuestion('a'),
        questionId: 'a',
        kind,
        waitingOn,
        version: 1,
        changedAt: new Date(EARLIER),
      }
      await expect(askDatabase(async (queries) => queries.insert(markTable).values(row))).rejects.toMatchObject({
        cause: { code: REFUSED_BY_A_CHECK },
      })
    })

    test('a text that the database cannot keep is a failure that does not repeat it', async () => {
      const refused = await store.changeMark(answer({ questionId: 'When is\u0000 the visit?' }))
      expect(refused).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table mark') })
      expect(JSON.stringify(refused)).not.toContain('visit')
    })

    test('one mailbox does not see the marks of another one', async () => {
      await store.changeMark(answer())
      expect(await createStore(database, randomUUID()).readMarks()).toEqual({ outcome: 'read', marks: {} })
    })

    test('has no drafts before the first one is saved', async () => {
      expect(await store.readDrafts()).toEqual({ outcome: 'read', drafts: [] })
    })

    test('keeps one draft for each request, the newest one last', async () => {
      expect(await store.saveDraft(makeDraft('a'), EARLIER)).toEqual({ outcome: 'saved' })
      await store.saveDraft(makeDraft('b'), EARLIER)
      await store.saveDraft(makeDraft('a', 'Nobody is known who can help'), LATER)
      expect(await createStore(database, mailboxId).readDrafts()).toEqual({
        outcome: 'read',
        drafts: [makeDraft('b'), makeDraft('a', 'Nobody is known who can help')],
      })
    })

    test('adding drafts never replaces one that is already there', async () => {
      await store.saveDraft(makeDraft('a', 'Newer'), LATER)
      const drafts = [makeDraft('a', 'Older'), makeDraft('b')]
      expect(await store.addMissingDrafts(drafts, EARLIER)).toEqual({ outcome: 'saved', addedCount: 1 })
      expect(await store.readDrafts()).toEqual({ outcome: 'read', drafts: [makeDraft('b'), makeDraft('a', 'Newer')] })
      expect(await store.addMissingDrafts(drafts, LATER)).toEqual({ outcome: 'saved', addedCount: 0 })
      expect(await store.addMissingDrafts([], LATER)).toEqual({ outcome: 'saved', addedCount: 0 })
    })

    test('of several drafts none is added when one of them cannot be saved', async () => {
      const refused = await store.addMissingDrafts([makeDraft('a'), makeDraft('fence\u0000')], EARLIER)
      expect(refused).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table draft') })
      expect(JSON.stringify(refused)).not.toMatch(/fence|decision/i)
      expect(await store.readDrafts()).toEqual({ outcome: 'read', drafts: [] })
    })

    test('a draft with messages and sources comes back unchanged', async () => {
      const draft: Draft = {
        requestId: 'a',
        nextStep: 'reply',
        messages: [{ to: 'anna@client.example', copyTo: null, text: 'Hello Anna,\n"yes" \\ it’s 23,000 €.' }],
        sources: [{ sourceId: 'fence', quote: 'The fence costs 23,000 €.' }],
        reason: 'The file has the price',
      }
      await store.saveDraft(draft, EARLIER)
      expect(await store.readDrafts()).toEqual({ outcome: 'read', drafts: [draft] })
    })

    test('loses no draft when two programs save many at once', async () => {
      const requestIds = Array.from({ length: 20 }, (_, index) => `request ${index}`)
      const saved = await Promise.all(
        requestIds.map((requestId, index) =>
          (index % 2 === 0 ? store : storeOfOther).saveDraft(makeDraft(requestId), EARLIER),
        ),
      )
      expect(saved).toEqual(requestIds.map(() => ({ outcome: 'saved' })))
      const read = await store.readDrafts()
      const readIds = read.outcome === 'read' ? read.drafts.map(({ requestId }) => requestId) : []
      expect(readIds.toSorted()).toEqual(requestIds.toSorted())
    })

    test('reports a broken entry until its request gets a new draft, and still saves other drafts', async () => {
      const questionId = 'when is the visit?'
      const broken = {
        mailboxId,
        questionKey: hashQuestion(questionId),
        questionId,
        content: { requestId: 7 },
        savedAt: new Date(EARLIER),
      }
      await askDatabase(async (queries) => queries.insert(draftTable).values(broken))
      const problem = { outcome: 'broken', reason: 'The table draft has 1 entry that cannot be read' }
      expect(await store.readDrafts()).toEqual(problem)
      expect(await store.saveDraft(makeDraft('a'), LATER)).toEqual({ outcome: 'saved' })
      expect(await store.readDrafts()).toEqual(problem)
      expect(await store.saveDraft(makeDraft(questionId), LATER)).toEqual({ outcome: 'saved' })
      expect(await store.readDrafts()).toMatchObject({ outcome: 'read' })
    })

    test('one mailbox does not see the drafts of another one', async () => {
      await store.saveDraft(makeDraft('a'), EARLIER)
      expect(await createStore(database, randomUUID()).readDrafts()).toEqual({ outcome: 'read', drafts: [] })
    })

    test('threads are read back as they were saved', async () => {
      expect(await store.readThreads()).toEqual({ outcome: 'read', threads: [] })
      expect(await store.saveThreads([fence, visit], EARLIER)).toEqual({ outcome: 'saved' })
      expect(await store.readThreads()).toEqual({
        outcome: 'read',
        threads: [visit, fence].map((thread) => ({ thread, contentHash: hashThread(thread), fetchedAt: EARLIER })),
      })
    })

    test('saving the same threads again changes nothing, also when a thread is in the list twice', async () => {
      await store.saveThreads([visit], EARLIER)
      expect(await store.saveThreads([visit, visit], LATER)).toEqual({ outcome: 'saved' })
      expect(await store.readThreads()).toMatchObject({ threads: [{ thread: visit, fetchedAt: EARLIER }] })
    })

    test('a thread that cannot be read is left out, and is written again with the next fetch', async () => {
      await store.saveThreads([visit, fence], EARLIER)
      const breakThread = (threadId: string) =>
        askDatabase(async (queries) =>
          queries
            .update(threadTable)
            .set({ content: { id: 7 } })
            .where(and(eq(threadTable.mailboxId, mailboxId), eq(threadTable.threadId, threadId))),
        )
      await breakThread(visit.id)
      expect(await store.readThreads()).toMatchObject({ outcome: 'read', threads: [{ thread: fence }] })
      await store.saveThreads([visit, fence], LATER)
      expect(await store.readThreads()).toMatchObject({
        threads: [
          { thread: visit, fetchedAt: LATER },
          { thread: fence, fetchedAt: EARLIER },
        ],
      })
    })

    test('a result that cannot be read counts as missing, and the others are still used', async () => {
      await store.saveThreads([visit, fence], EARLIER)
      await store.saveCheck(check)
      await store.saveCheck({ ...check, threadId: fence.id })
      await askDatabase(async (queries) =>
        queries
          .update(checkTable)
          .set({ result: { outcome: 'failed' } })
          .where(and(eq(checkTable.mailboxId, mailboxId), eq(checkTable.threadId, visit.id))),
      )
      expect(await store.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [{ ...check, threadId: fence.id }] })
      await store.saveCheck(check)
      expect(await store.readChecks(FINDER)).toMatchObject({ checks: [{}, {}] })
    })

    test('a thread with a new email replaces the old one, and a thread that is gone keeps its row', async () => {
      await store.saveThreads([visit, fence], EARLIER)
      await store.saveThreads([answeredVisit], LATER)
      expect(await store.readThreads()).toEqual({
        outcome: 'read',
        threads: [
          { thread: answeredVisit, contentHash: hashThread(answeredVisit), fetchedAt: LATER },
          { thread: fence, contentHash: hashThread(fence), fetchedAt: EARLIER },
        ],
      })
    })

    test('two programs can save the same threads at once, in any order', async () => {
      const threads = Array.from({ length: THREADS_AT_ONCE }, (_, index) => ({ ...visit, id: `thread ${index}` }))
      const saved = await Promise.all([
        store.saveThreads(threads, EARLIER),
        storeOfOther.saveThreads(threads.toReversed(), EARLIER),
      ])
      expect(saved).toEqual([{ outcome: 'saved' }, { outcome: 'saved' }])
    })

    test('of several threads none is saved when one of them cannot be saved', async () => {
      const unstorable = { ...fence, id: 'fence\u0000' }
      const refused = await store.saveThreads([visit, unstorable], EARLIER)
      expect(refused).toEqual({ outcome: 'failed', reason: expect.stringContaining('the table thread') })
      expect(JSON.stringify(refused)).not.toMatch(/Fence|visit|anna/i)
      expect(await store.readThreads()).toEqual({ outcome: 'read', threads: [] })
    })

    test('a result is read back for its own finder only, and the newest one replaces the old one', async () => {
      await store.saveThreads([visit], EARLIER)
      expect(await store.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [] })
      expect(await store.saveCheck(check)).toEqual({ outcome: 'saved' })
      expect(await store.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [check] })
      expect(await store.readChecks('claude-invented@2')).toEqual({ outcome: 'read', checks: [] })
      const newer: StoredCheck = { ...check, result: { outcome: 'checked', found: [] }, checkedAt: LATER }
      await store.saveCheck(newer)
      expect(await store.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [newer] })
    })

    describe('a paid failure that comes late', () => {
      const failure: StoredCheck = {
        ...check,
        result: { outcome: 'failed', reason: 'Claude sent an answer in the wrong format', isPaid: true },
        checkedAt: LATER,
      }

      test('never replaces a good answer to the same emails', async () => {
        await store.saveThreads([visit], EARLIER)
        await store.saveCheck(check)
        expect(await store.saveCheck(failure)).toEqual({ outcome: 'saved' })
        expect(await store.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [check] })
      })

      test('replaces an answer to older emails and an earlier failure, and a good answer replaces it', async () => {
        await store.saveThreads([visit], EARLIER)
        await store.saveCheck({ ...check, contentHash: 'of older emails' })
        await store.saveCheck(failure)
        expect(await store.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [failure] })
        const refusal: StoredCheck = { ...failure, result: { outcome: 'failed', reason: 'Refused', isRefused: true } }
        await store.saveCheck(refusal)
        expect(await store.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [refusal] })
        await store.saveCheck(check)
        expect(await store.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [check] })
      })

      test('loses also when both are saved at the same moment by two programs', async () => {
        await store.saveThreads([visit], EARLIER)
        for (let round = 0; round < ROUNDS_OF_A_RACE; round += 1) {
          await Promise.all([store.saveCheck(failure), storeOfOther.saveCheck(check)])
          expect(await store.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [check] })
          await store.saveCheck({ ...check, contentHash: 'of older emails' })
        }
      })
    })

    test('a result without its thread is refused', async () => {
      expect(await store.saveCheck(check)).toEqual({
        outcome: 'failed',
        reason: expect.stringContaining(REFUSED_WITHOUT_ITS_THREAD),
      })
    })

    test('one mailbox does not see the threads and results of another one', async () => {
      await store.saveThreads([visit], EARLIER)
      await store.saveCheck(check)
      const otherStore = createStore(database, randomUUID())
      expect(await otherStore.readThreads()).toEqual({ outcome: 'read', threads: [] })
      expect(await otherStore.readChecks(FINDER)).toEqual({ outcome: 'read', checks: [] })
    })
  })
}

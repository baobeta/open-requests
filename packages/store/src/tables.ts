import { sql } from 'drizzle-orm'
import { boolean, check, foreignKey, integer, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core'

const requiredTime = (name: string) => timestamp(name, { withTimezone: true }).notNull()

export const thread = pgTable(
  'thread',
  {
    mailboxId: text('mailbox_id').notNull(),
    threadId: text('thread_id').notNull(),
    contentHash: text('content_hash').notNull(),
    content: jsonb('content').notNull(),
    fetchedAt: requiredTime('fetched_at'),
  },
  (table) => [primaryKey({ columns: [table.mailboxId, table.threadId] })],
)

export const threadCheck = pgTable(
  'thread_check',
  {
    mailboxId: text('mailbox_id').notNull(),
    threadId: text('thread_id').notNull(),
    finder: text('finder').notNull(),
    contentHash: text('content_hash').notNull(),
    result: jsonb('result').notNull(),
    checkedAt: requiredTime('checked_at'),
  },
  (table) => [
    primaryKey({ columns: [table.mailboxId, table.threadId, table.finder] }),
    foreignKey({
      name: 'thread_check_has_a_thread',
      columns: [table.mailboxId, table.threadId],
      foreignColumns: [thread.mailboxId, thread.threadId],
    }).onDelete('cascade'),
  ],
)

export const draft = pgTable(
  'draft',
  {
    mailboxId: text('mailbox_id').notNull(),
    questionKey: text('question_key').notNull(),
    questionId: text('question_id').notNull(),
    content: jsonb('content').notNull(),
    savedAt: requiredTime('saved_at'),
  },
  (table) => [primaryKey({ columns: [table.mailboxId, table.questionKey] })],
)

export const mark = pgTable(
  'mark',
  {
    mailboxId: text('mailbox_id').notNull(),
    questionKey: text('question_key').notNull(),
    questionId: text('question_id').notNull(),
    kind: text('kind').notNull(),
    waitingOn: text('waiting_on'),
    version: integer('version').notNull(),
    changedAt: requiredTime('changed_at'),
  },
  (table) => [
    primaryKey({ columns: [table.mailboxId, table.questionKey] }),
    check(
      'mark_kind_is_known',
      sql`${table.kind} in ('open', 'answered', 'waiting', 'not-a-question', 'no-reply-needed')`,
    ),
    check('mark_waiting_names_a_person', sql`(${table.kind} = 'waiting') = (${table.waitingOn} is not null)`),
  ],
)

export const person = pgTable('person', {
  personId: text('person_id').primaryKey(),
  googleSubject: text('google_subject').notNull().unique(),
  address: text('address').notNull(),
  firstSignedInAt: requiredTime('first_signed_in_at'),
  lastSignedInAt: requiredTime('last_signed_in_at'),
})

const personWhoOwnsTheRow = () =>
  text('person_id')
    .notNull()
    .references(() => person.personId, { onDelete: 'cascade' })

export const gmailConnection = pgTable('gmail_connection', {
  personId: personWhoOwnsTheRow().primaryKey(),
  sealedToken: text('sealed_token').notNull(),
  grantedAt: requiredTime('granted_at'),
  needsSignIn: boolean('needs_sign_in').notNull(),
  lastFetch: jsonb('last_fetch'),
})

export const session = pgTable('session', {
  tokenHash: text('token_hash').primaryKey(),
  personId: personWhoOwnsTheRow(),
  createdAt: requiredTime('created_at'),
  lastUsedAt: requiredTime('last_used_at'),
})

export const signInAttempt = pgTable('sign_in_attempt', {
  stateHash: text('state_hash').primaryKey(),
  codeVerifier: text('code_verifier').notNull(),
  nonce: text('nonce').notNull(),
  askedForPermission: boolean('asked_for_permission').notNull(),
  createdAt: requiredTime('created_at'),
})

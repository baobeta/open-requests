import { sql, type Kysely } from 'kysely'

export const createFirstTables = async (queries: Kysely<unknown>): Promise<void> => {
  await sql`
    create table thread (
      mailbox_id text not null,
      thread_id text not null,
      content_hash text not null,
      content jsonb not null,
      fetched_at timestamptz not null,
      primary key (mailbox_id, thread_id)
    )
  `.execute(queries)
  await sql`
    create table thread_check (
      mailbox_id text not null,
      thread_id text not null,
      finder text not null,
      content_hash text not null,
      result jsonb not null,
      checked_at timestamptz not null,
      primary key (mailbox_id, thread_id, finder),
      foreign key (mailbox_id, thread_id) references thread on delete cascade
    )
  `.execute(queries)
  await sql`
    create table draft (
      mailbox_id text not null,
      question_key text not null,
      question_id text not null,
      content jsonb not null,
      saved_at timestamptz not null,
      primary key (mailbox_id, question_key)
    )
  `.execute(queries)
  await sql`
    create table mark (
      mailbox_id text not null,
      question_key text not null,
      question_id text not null,
      kind text not null check (kind in ('open', 'answered', 'waiting', 'not-a-question', 'no-reply-needed')),
      waiting_on text check ((kind = 'waiting') = (waiting_on is not null)),
      version integer not null,
      changed_at timestamptz not null,
      primary key (mailbox_id, question_key)
    )
  `.execute(queries)
}

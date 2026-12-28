import type { ColumnType } from 'kysely'

type JsonColumn = ColumnType<unknown, string, string>
type TimeColumn = ColumnType<Date, string, string>

export type Tables = {
  thread: {
    mailbox_id: string
    thread_id: string
    content_hash: string
    content: JsonColumn
    fetched_at: TimeColumn
  }
  thread_check: {
    mailbox_id: string
    thread_id: string
    finder: string
    content_hash: string
    result: JsonColumn
    checked_at: TimeColumn
  }
  draft: {
    mailbox_id: string
    question_key: string
    question_id: string
    content: JsonColumn
    saved_at: TimeColumn
  }
  mark: {
    mailbox_id: string
    question_key: string
    question_id: string
    kind: string
    waiting_on: string | null
    version: number
    changed_at: TimeColumn
  }
}

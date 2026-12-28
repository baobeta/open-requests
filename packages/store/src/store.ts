import type { Failure } from '@open-requests/core/commandResult'
import type { Draft } from '@open-requests/core/draft'
import type { Thread } from '@open-requests/core/mail'
import type { MarkChange, MarkOutcome, SavedMarks } from '@open-requests/core/markChange'
import type { SavedDraft, SavedDrafts } from '@open-requests/core/savedDrafts'
import type { StoredCheck, StoredThread } from '@open-requests/core/threadChecks'

export type Saved = { outcome: 'saved' }

export type Store = {
  saveThreads: (threads: Thread[], fetchedAt: string) => Promise<Saved | Failure>
  readThreads: () => Promise<{ outcome: 'read'; threads: StoredThread[] } | Failure>
  readChecks: (finder: string) => Promise<{ outcome: 'read'; checks: StoredCheck[] } | Failure>
  saveCheck: (check: StoredCheck) => Promise<Saved | Failure>
  readDrafts: () => Promise<SavedDrafts>
  saveDraft: (draft: Draft, savedAt: string) => Promise<SavedDraft>
  addMissingDrafts: (drafts: Draft[], savedAt: string) => Promise<(Saved & { addedCount: number }) | Failure>
  readMarks: () => Promise<{ outcome: 'read'; marks: SavedMarks } | Failure>
  changeMark: (change: MarkChange) => Promise<MarkOutcome | Failure>
  close: () => Promise<void>
}

export type DraftStore = Pick<Store, 'readDrafts' | 'saveDraft'>

import type { Failure } from '@open-requests/core/commandResult'
import type { Draft } from '@open-requests/core/draft'
import type { MarkChange, MarkOutcome, SavedMarks } from '@open-requests/core/markChange'
import type { SavedDraft, SavedDrafts } from '@open-requests/core/savedDrafts'

export type Store = {
  readDrafts: () => Promise<SavedDrafts>
  saveDraft: (draft: Draft, savedAt: string) => Promise<SavedDraft>
  readMarks: () => Promise<{ outcome: 'read'; marks: SavedMarks } | Failure>
  changeMark: (change: MarkChange) => Promise<MarkOutcome | Failure>
  close: () => Promise<void>
}

export type DraftStore = Pick<Store, 'readDrafts' | 'saveDraft'>

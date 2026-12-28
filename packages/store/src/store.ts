import type { Failure } from '@open-requests/core/commandResult'
import type { MarkChange, MarkOutcome, SavedMarks } from '@open-requests/core/markChange'

export type Store = {
  readMarks: () => Promise<{ outcome: 'read'; marks: SavedMarks } | Failure>
  changeMark: (change: MarkChange) => Promise<MarkOutcome | Failure>
  close: () => Promise<void>
}

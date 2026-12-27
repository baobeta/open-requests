import type { ReactNode } from 'react'
import type { RowView } from '../../core/pageView.ts'

type RowsProps = { rows: RowView[]; onSelect: (id: string) => void; openThread: ReactNode }

export const Rows = ({ rows, onSelect, openThread }: RowsProps) => (
  <ul className="rows">
    {rows.map(({ id, askedBy, question, note, draftSign, wait, shareOfLongestWait, isLongWait, isSelected }) => (
      <li key={id}>
        <button
          type="button"
          className="row"
          data-row={id}
          data-long-wait={isLongWait || undefined}
          aria-expanded={isSelected}
          onClick={() => onSelect(id)}
        >
          <span className="row-person">{askedBy}</span>
          <span className="row-question">
            {question}
            {note && <span className="row-note">{note}</span>}
            {draftSign && <span className="row-draft">{draftSign}</span>}
          </span>
          <span className="row-wait">{wait}</span>
          <span className="wait-line" style={{ inlineSize: `${shareOfLongestWait * 100}%` }} />
        </button>
        {isSelected && openThread}
      </li>
    ))}
  </ul>
)

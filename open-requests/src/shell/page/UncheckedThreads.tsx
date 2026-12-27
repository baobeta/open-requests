import type { ReactNode } from 'react'
import type { PageView } from '../../core/pageView.ts'

type UncheckedThreadsProps = {
  threads: PageView['notChecked']
  onSelect: (id: string) => void
  openThread: ReactNode
}

export const UncheckedThreads = ({ threads, onSelect, openThread }: UncheckedThreadsProps) =>
  threads.length > 0 && (
    <section>
      <h2>Could not be checked</h2>
      <p className="section-note">There may be open questions in here. Please read them yourself.</p>
      <ul className="rows">
        {threads.map(({ id, subject, reason, isSelected }) => (
          <li key={id}>
            <button
              type="button"
              className="row row-unchecked"
              data-row={id}
              aria-expanded={isSelected}
              onClick={() => onSelect(id)}
            >
              <span className="row-person">{subject}</span>
              <span className="row-question">{reason}</span>
            </button>
            {isSelected && openThread}
          </li>
        ))}
      </ul>
    </section>
  )

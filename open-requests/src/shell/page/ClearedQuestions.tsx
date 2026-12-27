import type { PageView } from '../../core/pageView.ts'

type ClearedQuestionsProps = { questions: PageView['cleared']; onPutBack: (id: string) => void }

export const ClearedQuestions = ({ questions, onPutBack }: ClearedQuestionsProps) =>
  questions.length > 0 && (
    <details className="cleared">
      <summary>Cleared ({questions.length})</summary>
      <ul className="rows">
        {questions.map(({ id, askedBy, question, note }) => (
          <li key={id} className="row">
            <span className="row-person">{askedBy}</span>
            <span className="row-question">
              {question}
              <span className="row-note">{note}</span>
            </span>
            <button type="button" className="quiet-action" aria-label={`Put back: ${question}`} onClick={() => onPutBack(id)}>
              Put back
            </button>
          </li>
        ))}
      </ul>
    </details>
  )

import type { Mark } from '../../core/marks.ts'
import type { MarkedText } from '../../core/highlight.ts'
import type { EmailView, ThreadView } from '../../core/pageView.ts'
import { useIsQuestionOffScreen } from './useIsQuestionOffScreen.ts'
import { WaitingForm } from './WaitingForm.tsx'

type ThreadProps = {
  thread: ThreadView
  isScrollable: boolean
  isNaming: boolean
  onStartNaming: () => void
  onStopNaming: () => void
  onMark: (mark: Mark | null) => void
  onClose: () => void
}

const TextWithQuestion = ({ before, question, after }: MarkedText) => (
  <>
    {before}
    {question && <mark>{question}</mark>}
    {after}
  </>
)

const EmailText = ({ from, address, recipients, sentOn, isOutside, body }: EmailView) => (
  <article className={isOutside ? 'email' : 'email email-from-firm'}>
    <header>
      <h3>{from}</h3>
      <p className="email-date">{sentOn}</p>
      <p>{address}</p>
      <p>{recipients}</p>
    </header>
    <p className="email-body">
      <TextWithQuestion {...body} />
    </p>
  </article>
)

const scrollToQuestion = () => document.querySelector('mark')?.scrollIntoView()

type ActionsProps = Omit<ThreadProps, 'isScrollable' | 'onClose'>

const Actions = ({ thread, isNaming, onStartNaming, onStopNaming, onMark }: ActionsProps) => {
  const isWaiting = thread.waitsOn !== ''
  if (isNaming)
    return (
      <WaitingForm
        key={thread.waitsOn}
        person={thread.waitsOn}
        onSave={(on) => onMark({ kind: 'waiting', on })}
        onCancel={onStopNaming}
      />
    )
  return (
    <div className="actions">
      <button type="button" className="main-action" onClick={() => onMark({ kind: 'answered' })}>
        Answered
      </button>
      <button type="button" data-start-naming onClick={onStartNaming}>
        {isWaiting ? 'Change person' : 'Waiting on someone'}
      </button>
      <button type="button" onClick={() => onMark({ kind: 'not-a-question' })}>
        Not a question
      </button>
      {isWaiting && (
        <button type="button" onClick={() => onMark(null)}>
          Put back
        </button>
      )}
    </div>
  )
}

export const Thread = ({ thread, isScrollable, onClose, ...actions }: ThreadProps) => {
  const isQuestionOffScreen = useIsQuestionOffScreen()
  return (
    <section className="thread" aria-label="Email thread">
      <header className="thread-header">
        <h2 tabIndex={-1} data-thread-title>
          <TextWithQuestion {...thread.subject} />
        </h2>
        <button type="button" className="quiet-action" onClick={onClose}>
          Close
        </button>
        {thread.summary && <p>{thread.summary}</p>}
        {thread.warning && (
          <p className="warning">
            <strong>{thread.warning.title}.</strong> {thread.warning.text}
          </p>
        )}
        {!isScrollable && isQuestionOffScreen && (
          <button type="button" className="quiet-action show-question" onClick={scrollToQuestion}>
            Show the question in the email
          </button>
        )}
      </header>
      <div className="emails" role="group" aria-label="Emails" tabIndex={isScrollable ? 0 : undefined}>
        {thread.emails.map((email) => (
          <EmailText key={email.id} {...email} />
        ))}
      </div>
      {thread.canBeCleared && <Actions thread={thread} {...actions} />}
    </section>
  )
}

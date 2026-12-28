import type { DraftMessageView, DraftView } from '../../core/draftView.ts'
import { TextWithMark } from './TextWithMark.tsx'

type DraftProps = { draft: DraftView; onCopy: (message: DraftMessageView) => void }

type MessageProps = { message: DraftMessageView; onCopy: () => void }

const Message = ({
  message: { receiver, address, copyNote, text, copyLabel, copyStatus, hasCopyFailed },
  onCopy,
}: MessageProps) => (
  <article className="draft-message">
    <header>
      <h4>To {receiver}</h4>
      <p>{address}</p>
      {copyNote && <p className="draft-copy">{copyNote}</p>}
      <button type="button" aria-label={`${copyLabel}: message to ${receiver}`} onClick={onCopy}>
        {copyLabel}
      </button>
      <p role="status" className={hasCopyFailed ? undefined : 'only-read-aloud'}>
        {copyStatus}
      </p>
    </header>
    <p className="email-body">{text}</p>
  </article>
)

export const Draft = ({ draft: { nextStep, reason, note, messages, sources }, onCopy }: DraftProps) => (
  <section className="draft" aria-labelledby="draft-title">
    <h3 id="draft-title" tabIndex={-1} data-draft-title>
      {nextStep}
    </h3>
    <p>{reason}</p>
    <p className="draft-note">{note}</p>
    {messages.map((message) => (
      <Message key={message.id} message={message} onCopy={() => onCopy(message)} />
    ))}
    {sources.length > 0 && (
      <>
        <h4>Where this comes from</h4>
        <ul className="draft-sources">
          {sources.map(({ title, day, passages }, index) => (
            <li key={index}>
              <p>
                {title}
                {day && `, ${day}`}
              </p>
              {passages.map((passage, position) => (
                <blockquote key={position}>
                  <TextWithMark {...passage} />
                </blockquote>
              ))}
            </li>
          ))}
        </ul>
      </>
    )}
  </section>
)

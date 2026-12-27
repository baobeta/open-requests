import { judgeFirstReply, judgeFullAnswer } from './domain/judge'
import { reviewRequest } from './domain/review'
import { ASKERS, CAUSES, CHANNELS, CONSEQUENCES, FIRST_REPLY_CAUSES, YES_NO, type Cause, type ClientRequest, type Study } from './domain/types'
import { DateField, SelectField, TextField } from './fields'
import { CAUSE_TEXT, showDays } from './format'

interface Props {
  study: Study
  request: ClientRequest
  onChange: (change: Partial<ClientRequest>) => void
  onDelete: () => void
}

export function RequestForm({ study, request, onChange, onDelete }: Props) {
  const { settings, projects } = study
  const { nextRequiredField, nonBlockingNotes } = reviewRequest(request, settings)
  const first = judgeFirstReply(request, settings)
  const lateFirst = first.status === 'late'
  const lateFull = judgeFullAnswer(request, settings) === 'late'
  const isLate = lateFirst || lateFull
  const waited = lateFull && (request.fullAnswerCause === 'D1' || request.fullAnswerCause === 'D2')
  const cause = (lateFull && request.fullAnswerCause) || (lateFirst && request.firstReplyCause) || null
  const field = <K extends keyof ClientRequest>(key: K) => ({
    value: request[key],
    onChange: (value: ClientRequest[K]) => onChange({ [key]: value } as Partial<ClientRequest>),
  })

  return (
    <form className="panel request-form" aria-label="Request details" onSubmit={(event) => event.preventDefault()}>
      <p className={nextRequiredField ? 'next' : 'next done'} role="status">{nextRequiredField ?? 'Finished'}</p>
      {nonBlockingNotes.map((note) => <p key={note} className="note">{note}</p>)}

      <TextField label="Request, without names" {...field('title')} />
      <div className="pair">
        <SelectField label="Project" options={projects.map((project) => project.code)} {...field('project')} />
        <SelectField label="Asked by" options={ASKERS} {...field('askedBy')} />
      </div>
      <SelectField label="Arrived through" options={CHANNELS} {...field('channel')} />
      <div className="pair">
        <DateField label="Arrived" {...field('received')} />
        <DateField label="First reply" {...field('firstReply')} hint="It answers, or says what happens next and by when. Leave empty if none." />
        <DateField label="Needed or promised by" {...field('needed')} />
        <DateField label="Full answer" {...field('fullAnswer')} hint="Leave empty if none." />
      </div>
      <SelectField label="Did it ask you to fix or complete something already sent?" options={YES_NO} {...field('incompleteFile')} />

      {lateFirst && (
        <CausePicker
          question="Why was the first reply late?" causes={FIRST_REPLY_CAUSES} {...field('firstReplyCause')}
          fact={request.firstReply ? `It took ${showDays(first.workingDaysElapsed, 'working day')}.` : `None after ${showDays(first.workingDaysElapsed, 'working day')}.`}
        />
      )}
      {lateFull && (
        <CausePicker
          question="Why was the full answer late?" causes={CAUSES} {...field('fullAnswerCause')}
          fact="Choose the first step that failed. If you asked for the input late, choose the earlier step."
        />
      )}
      {isLate && <TextField label="Proof of the cause" {...field('proof')} hint={cause ? `For example: ${CAUSE_TEXT[cause].proof.toLowerCase()}.` : 'What in the email or your notes shows it?'} />}
      {waited && (
        <div className="pair">
          <TextField label="Input that was missing" {...field('missingInput')} />
          <TextField label="Who owed it (role, not name)" {...field('inputOwner')} />
          <DateField label="You asked for it on" {...field('inputAsked')} />
          <DateField label="It arrived on" {...field('inputArrived')} />
          <SelectField label="Was the client told about the wait?" options={YES_NO} {...field('clientTold')} />
        </div>
      )}
      {(isLate || request.incompleteFile === 'Yes') && <SelectField label="What happened next?" options={CONSEQUENCES} {...field('consequence')} />}
      <button type="button" className="quiet danger" onClick={onDelete}>Delete request</button>
    </form>
  )
}

interface CausePickerProps<T extends Cause> {
  question: string
  fact: string
  causes: readonly T[]
  value: T | ''
  onChange: (cause: T) => void
}

function CausePicker<T extends Cause>({ question, fact, causes, value, onChange }: CausePickerProps<T>) {
  return (
    <fieldset className="causes">
      <legend>{question}</legend>
      <p>{fact}</p>
      {causes.map((cause) => (
        <label key={cause} className="cause">
          <input type="radio" name={question} checked={value === cause} onChange={() => onChange(cause)} />
          <span><strong>{CAUSE_TEXT[cause].label}</strong> {CAUSE_TEXT[cause].when}</span>
        </label>
      ))}
    </fieldset>
  )
}

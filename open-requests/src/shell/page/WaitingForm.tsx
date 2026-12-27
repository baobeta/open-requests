import { useState, type KeyboardEvent, type SubmitEvent } from 'react'
import { LONGEST_PERSON_NAME, readPersonName } from '../../core/marks.ts'

type WaitingFormProps = { person: string; onSave: (person: string) => void; onCancel: () => void }

export const WaitingForm = ({ person, onSave, onCancel }: WaitingFormProps) => {
  const [text, setText] = useState(person)

  const save = (event: SubmitEvent) => {
    event.preventDefault()
    const name = readPersonName(text)
    if (name) onSave(name)
  }

  const cancelOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    onCancel()
  }

  return (
    <form className="actions" onSubmit={save} onKeyDown={cancelOnEscape}>
      <label htmlFor="waiting-person">Who are you waiting for?</label>
      <input
        id="waiting-person"
        name="waiting-person"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={LONGEST_PERSON_NAME}
        autoComplete="off"
        autoFocus
      />
      <button type="submit" className="main-action" disabled={readPersonName(text) === null}>
        Save
      </button>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </form>
  )
}

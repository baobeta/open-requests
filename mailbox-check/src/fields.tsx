import { useId, type ReactNode } from 'react'

interface FieldProps<T> {
  label: string
  value: T
  onChange: (value: T) => void
  hint?: string
}

function Field({ label, hint, children }: { label: string; hint?: string; children: (ids: { id: string; hintId?: string }) => ReactNode }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({ id, hintId })}
      {hint && <small id={hintId}>{hint}</small>}
    </div>
  )
}

export const TextField = ({ value, onChange, ...rest }: FieldProps<string>) => (
  <Field {...rest}>
    {({ id, hintId }) => <input id={id} aria-describedby={hintId} type="text" value={value} onChange={(e) => onChange(e.target.value)} />}
  </Field>
)

export const DateField = ({ value, onChange, ...rest }: FieldProps<string>) => (
  <Field {...rest}>
    {({ id, hintId }) => <input id={id} aria-describedby={hintId} type="date" value={value} onChange={(e) => onChange(e.target.value)} />}
  </Field>
)

export function SelectField<T extends string>({ value, onChange, options, ...rest }: FieldProps<T | ''> & { options: readonly T[] }) {
  return (
    <Field {...rest}>
      {({ id, hintId }) => (
        <select id={id} aria-describedby={hintId} value={value} onChange={(e) => onChange(e.target.value as T | '')}>
          <option value="">Choose</option>
          {options.map((option) => <option key={option}>{option}</option>)}
        </select>
      )}
    </Field>
  )
}

export function NumberField({ value, onChange, min = 0, max, ...rest }: FieldProps<number | null> & { min?: number; max?: number }) {
  return (
    <Field {...rest}>
      {({ id, hintId }) => (
        <input
          id={id} aria-describedby={hintId} type="number" min={min} max={max} step={1} value={value ?? ''}
          onChange={(e) => {
            if (e.target.value === '') return onChange(null)
            const next = Math.round(Number(e.target.value))
            if (next >= min && (max === undefined || next <= max)) onChange(next)
          }}
        />
      )}
    </Field>
  )
}

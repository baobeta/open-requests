import { useEffect, useRef, useState } from 'react'
import { judgeFirstReply, judgeFullAnswer } from './domain/judge'
import { reviewRequest } from './domain/review'
import { emptyRequest } from './domain/study'
import type { ClientRequest, Settings, Study } from './domain/types'
import { showDays } from './format'
import { RequestForm } from './RequestForm'
import { spanOf, Timeline } from './Timeline'

export function RequestsView({ study, onChange }: { study: Study; onChange: (study: Study) => void }) {
  const { requests, settings } = study
  const [selectedId, setSelectedId] = useState<string | null>(requests[0]?.id ?? null)
  const selected = requests.find((request) => request.id === selectedId)
  const form = useRef<HTMLDivElement>(null)
  const shownId = useRef(selectedId)

  useEffect(() => {
    if (selectedId === shownId.current) return
    shownId.current = selectedId
    scrollFormIntoViewOnNarrowScreens(form.current)
  }, [selectedId])

  const scale = Math.max(14, ...requests.map((request) => spanOf(request, settings)))

  function add() {
    const request = emptyRequest(crypto.randomUUID(), selected?.project ?? study.projects[0]?.code ?? '')
    onChange({ ...study, requests: [...requests, request] })
    setSelectedId(request.id)
  }
  function remove(id: string) {
    if (!window.confirm('Delete this request?')) return
    const index = requests.findIndex((request) => request.id === id)
    const rest = requests.filter((request) => request.id !== id)
    onChange({ ...study, requests: rest })
    setSelectedId((rest[index] ?? rest[index - 1])?.id ?? null)
  }

  if (requests.length === 0) {
    return (
      <section className="empty">
        <h2>No requests yet</h2>
        <p>Start with one project. Go through its mail from 30 to 90 days ago and add every request from outside your firm.</p>
        <button type="button" className="primary" onClick={add}>Add request</button>
      </section>
    )
  }

  return (
    <div className="requests">
      <section>
        <div className="list-head">
          <h2>{showDays(requests.length, 'request')}</h2>
          <button type="button" className="primary" onClick={add}>Add request</button>
        </div>
        <ul className="legend" aria-label="Colours">
          <li><i className="silent" />Before the first reply</li>
          <li><i className="working" />Replied, answer not complete</li>
          <li><i className="overdue" />After the date needed</li>
        </ul>
        <ul className="list">
          {requests.map((request, index) => (
            <li key={request.id}>
              <button type="button" className="row" aria-pressed={request.id === selectedId} onClick={() => setSelectedId(request.id)}>
                <span className="row-title">{request.title || `Request ${index + 1}`}</span>
                <span className="row-project">{request.project}</span>
                <Timeline request={request} settings={settings} scale={scale} />
                <RowStatus request={request} settings={settings} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div ref={form} className="form-side">
      {selected && (
        <RequestForm
          key={selected.id} study={study} request={selected} onDelete={() => remove(selected.id)}
          onChange={(change) => onChange({ ...study, requests: requests.map((r) => (r.id === selected.id ? { ...r, ...change } : r)) })}
        />
      )}
      </div>
    </div>
  )
}

function scrollFormIntoViewOnNarrowScreens(formElement: HTMLDivElement | null) {
  if (window.matchMedia?.('(max-width: 60rem)').matches) formElement?.scrollIntoView({ block: 'start' })
}

function RowStatus({ request, settings }: { request: ClientRequest; settings: Settings }) {
  const { nextRequiredField } = reviewRequest(request, settings)
  const first = judgeFirstReply(request, settings)
  const full = judgeFullAnswer(request, settings)
  const late = [first.status === 'late' && 'first reply', full === 'late' && 'full answer'].filter(Boolean).join(' and ')
  return (
    <span className="row-status">
      <span className={late ? 'is-late' : undefined}>{late ? `Late ${late}` : first.status === 'unknown' ? 'Not dated yet' : 'Nothing late'}</span>
      {nextRequiredField && <span className="todo">{nextRequiredField}</span>}
    </span>
  )
}

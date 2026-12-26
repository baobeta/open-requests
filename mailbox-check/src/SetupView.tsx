import { useState } from 'react'
import { DateField, NumberField } from './fields'
import type { Project, Settings, Study } from './domain/types'
import { showDate, showDays } from './format'

interface Props {
  study: Study
  onChange: (study: Study) => void
  onDone: () => void
}

export function SetupView({ study, onChange, onDone }: Props) {
  const { settings, projects } = study
  const [holiday, setHoliday] = useState('')
  const count = study.requests.length
  const rejudges = count > 0 ? `Changing this judges your ${showDays(count, 'request')} again.` : undefined
  const set = (change: Partial<Settings>) => onChange({ ...study, settings: { ...settings, ...change } })
  const setProject = (index: number, change: Partial<Project>) =>
    onChange({ ...study, projects: projects.map((project, i) => (i === index ? { ...project, ...change } : project)) })

  return (
    <div className="setup">
      <section className="intro">
        <h2>Why are some requests answered late?</h2>
        <p>
          List past requests on 3 to 5 busy projects. This page works out which answers were late, asks why, and counts the reasons.
          It is about how the work flows, not how well you do your job.
        </p>
        <ol>
          <li>Ask your firm for permission first.</li>
          <li>List every outside request that arrived 30 to 90 days ago, not only the late ones. Include web portals, copied emails, and requests answered by phone or in a meeting.</li>
          <li>Look at the email or your notes for each date and cause. Do not rely on memory.</li>
          <li>Share only the counts from Results.</li>
        </ol>
        <p className="privacy">
          What you type stays in this browser and is never sent anywhere. Do not type client names or copy email text.
          Use “Save file” to keep a backup.
        </p>
        <button type="button" className="primary" onClick={onDone}>Go to requests</button>
      </section>

      <section className="panel">
        <h2>Agree these before you start</h2>
        <DateField label="Date of this check" value={settings.checkDate} onChange={(checkDate) => set({ checkDate })} hint="Requests with no answer are judged on this date." />
        <NumberField label="A first reply is late after (working days)" value={settings.firstReplyLimit} onChange={(n) => n !== null && set({ firstReplyLimit: n })} hint={rejudges} />
        <NumberField label="Fewest late cases needed to name a cause" min={1} value={settings.minCases} onChange={(n) => n !== null && set({ minCases: n })} />
        <NumberField
          label="Stop if fewer than this many percent were late and caused harm" max={100}
          value={settings.stopShare === null ? null : Math.round(settings.stopShare * 100)}
          onChange={(n) => set({ stopShare: n === null ? null : n / 100 })}
          hint={settings.stopShare === null ? 'Not set yet. Results stay hidden until you choose it.' : 'Do not change this after you have seen the results.'}
        />
      </section>

      <section className="panel">
        <h2>Projects</h2>
        <p>Use codes, not names. Size matters because 20 small jobs differ from 20 large ones.</p>
        <table className="projects">
          <thead><tr><th scope="col">Code</th><th scope="col">Type</th><th scope="col">Hours or fee</th></tr></thead>
          <tbody>
            {projects.map((project, index) => (
              <tr key={project.code}>
                <th scope="row">{project.code}</th>
                <td><input aria-label={`Type of ${project.code}`} placeholder="Solar, wind, grid" value={project.kind} onChange={(e) => setProject(index, { kind: e.target.value })} /></td>
                <td><input aria-label={`Size of ${project.code}`} value={project.size} onChange={(e) => setProject(index, { size: e.target.value })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" className="quiet" onClick={() => onChange({ ...study, projects: [...projects, { code: `P${projects.length + 1}`, kind: '', size: '' }] })}>Add project</button>
      </section>

      <section className="panel">
        <h2>Public holidays</h2>
        <p>These do not count as working days. {rejudges}</p>
        <div className="inline">
          <DateField label="Holiday" value={holiday} onChange={setHoliday} />
          <button
            type="button" className="quiet" disabled={!holiday || settings.holidays.includes(holiday)}
            onClick={() => { set({ holidays: [...settings.holidays, holiday].sort() }); setHoliday('') }}
          >
            Add holiday
          </button>
        </div>
        <ul className="holidays">
          {settings.holidays.map((date) => (
            <li key={date}>
              {showDate(date)}
              <button type="button" className="quiet" aria-label={`Remove ${showDate(date)}`} onClick={() => set({ holidays: settings.holidays.filter((d) => d !== date) })}>Remove</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

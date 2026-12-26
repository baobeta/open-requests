import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { parseStudy } from './domain/study'
import type { Study } from './domain/types'
import { showDays } from './format'
import { RequestsView } from './RequestsView'
import { ResultsView } from './ResultsView'
import { SetupView } from './SetupView'
import { downloadStudy, isUntouched, loadStudy, onOtherTabSave, saveStudy } from './storage'

const VIEWS = ['Set up', 'Requests', 'Results'] as const
type View = (typeof VIEWS)[number]

export function App() {
  const [loaded] = useState(loadStudy)
  const [study, setStudy] = useState<Study>(loaded.study)
  const [view, setView] = useState<View>(loaded.study.requests.length > 0 ? 'Requests' : 'Set up')
  const [problem, setProblem] = useState(loaded.problem)
  const [saved, setSaved] = useState(true)
  const fileInput = useRef<HTMLInputElement>(null)

  // Work from another tab is already stored. Writing it back could undo newer typing there.
  const fromOtherTab = useRef<Study | null>(null)
  useEffect(() => {
    if (study !== fromOtherTab.current) setSaved(saveStudy(study))
  }, [study])
  useEffect(() => onOtherTabSave((other) => {
    fromOtherTab.current = other
    setStudy(other)
  }), [])
  useEffect(() => {
    if (saved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saved])

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    try {
      const opened = parseStudy(await file.text())
      if (isUntouched(study) || window.confirm(`Replace everything on this page with the file? This includes ${showDays(study.requests.length, 'request')}, the projects and all settings.`)) {
        setStudy(opened)
        setProblem(null)
        setView('Requests')
      }
    } catch {
      setProblem(`“${file.name}” is not a mailbox check file. Nothing was changed.`)
    } finally {
      input.value = ''
    }
  }

  return (
    <>
      <header className="top">
        <h1>Mailbox check</h1>
        <nav aria-label="Pages">
          {VIEWS.map((name) => (
            <button key={name} type="button" className="tab" aria-current={view === name ? 'page' : undefined} onClick={() => setView(name)}>
              {name}
            </button>
          ))}
        </nav>
        <div className="file-actions">
          <button type="button" className="quiet" onClick={() => fileInput.current?.click()}>Open file</button>
          <button type="button" className="quiet" onClick={() => downloadStudy(study)}>Save file</button>
          <input ref={fileInput} type="file" accept=".json" hidden onChange={openFile} />
        </div>
      </header>
      {problem && <p role="alert" className="alert">{problem}</p>}
      {!saved && <p role="alert" className="alert">This browser is blocking storage, so your work is not being saved. Use “Save file” before you close the page.</p>}
      <main>
        {view === 'Set up' && <SetupView study={study} onChange={setStudy} onDone={() => setView('Requests')} />}
        {view === 'Requests' && <RequestsView study={study} onChange={setStudy} />}
        {view === 'Results' && <ResultsView study={study} onSetUp={() => setView('Set up')} />}
      </main>
    </>
  )
}

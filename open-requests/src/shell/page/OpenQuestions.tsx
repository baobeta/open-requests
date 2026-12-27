import { useEffect, useMemo, useState } from 'react'
import { writeMarks, type Mark } from '../../core/marks.ts'
import type { PageList } from '../../core/pageList.ts'
import {
  adoptSavedMarks,
  changeQuestion,
  chooseProject,
  closeThread,
  dismissNotice,
  openPage,
  selectRow,
  startNaming,
  stopNaming,
  undoLastChange,
} from '../../core/pageState.ts'
import { viewPage } from '../../core/pageView.ts'
import { ClearedQuestions } from './ClearedQuestions.tsx'
import { Notice } from './Notice.tsx'
import { PageHeader } from './PageHeader.tsx'
import { Rows } from './Rows.tsx'
import { loadChoices, saveMarks, saveProject, watchMarksInOtherTabs } from './savedChoices.ts'
import { Thread } from './Thread.tsx'
import { UncheckedThreads } from './UncheckedThreads.tsx'
import { useFocus } from './useFocus.ts'
import { useWideScreen } from './useWideScreen.ts'

export const OpenQuestions = ({ list }: { list: PageList }) => {
  const [state, setState] = useState(() => openPage(list, loadChoices()))
  const [isSaved, setIsSaved] = useState(true)
  const isWide = useWideScreen()
  const view = useMemo(() => viewPage(list, state), [list, state])
  const { marks, project } = state

  useEffect(() => setIsSaved(saveMarks(writeMarks(marks))), [marks])
  useEffect(() => void saveProject(project), [project])
  useEffect(
    () => watchMarksInOtherTabs((savedMarks) => setState((current) => adoptSavedMarks(list, current, savedMarks))),
    [list],
  )
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setState(closeThread)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [])
  useFocus(state, isWide)

  const select = (id: string) => setState((current) => selectRow(current, id))
  const mark = (id: string, change: Mark | null) => setState((current) => changeQuestion(list, current, id, change))
  const showProject = (name: string | null) => setState((current) => chooseProject(list, current, name))

  const { thread } = view
  const openThread = thread && (
    <Thread
      key={thread.id}
      thread={thread}
      isScrollable={isWide}
      isNaming={state.isNaming}
      onStartNaming={() => setState(startNaming)}
      onStopNaming={() => setState(stopNaming)}
      onMark={(change) => mark(thread.id, change)}
      onClose={() => setState(closeThread)}
    />
  )
  const threadInList = isWide ? null : openThread

  return (
    <div className={isWide && thread ? 'page page-with-thread' : 'page'}>
      <main className="list">
        <PageHeader view={view} project={project} isSaved={isSaved} onChooseProject={showProject} />
        {view.emptyMessage && (
          <div className="empty">
            <p>{view.emptyMessage}</p>
            {view.canShowAllProjects && (
              <button type="button" className="main-action" onClick={() => showProject(null)}>
                Show all projects
              </button>
            )}
          </div>
        )}
        {(view.groups.length > 0 || view.waiting.length > 0) && (
          <div className="timeline">
            <p className="timeline-ends">
              <span>{view.earliestDay}</span>
              <span>{view.today}</span>
            </p>
            {view.groups.map((group) => (
              <section key={group.project}>
                <h2>{group.project}</h2>
                <Rows rows={group.rows} onSelect={select} openThread={threadInList} />
              </section>
            ))}
            {view.waiting.length > 0 && (
              <section>
                <h2>Waiting on someone</h2>
                <Rows rows={view.waiting} onSelect={select} openThread={threadInList} />
              </section>
            )}
          </div>
        )}
        <UncheckedThreads threads={view.notChecked} onSelect={select} openThread={threadInList} />
        <ClearedQuestions questions={view.cleared} onPutBack={(id) => mark(id, null)} />
      </main>
      {isWide && openThread}
      <Notice
        notice={view.notice}
        onUndo={() => setState((current) => undoLastChange(list, current))}
        onDismiss={() => setState(dismissNotice)}
      />
    </div>
  )
}

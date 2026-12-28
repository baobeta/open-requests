import { useCallback, useEffect, useMemo, useState } from 'react'
import type { DraftMessageView } from '../../core/draftView.ts'
import { writeMarks, type Mark } from '../../core/marks.ts'
import type { PageDrafts } from '../../core/pageDrafts.ts'
import type { PageList } from '../../core/pageList.ts'
import {
  adoptSavedMarks,
  changeQuestion,
  chooseProject,
  closeThread,
  dismissNotice,
  openPage,
  rememberCopy,
  selectRow,
  startNaming,
  stopNaming,
  undoLastChange,
  type PageState,
} from '../../core/pageState.ts'
import { viewPage } from '../../core/pageView.ts'
import { ClearedQuestions } from './ClearedQuestions.tsx'
import { copyText } from './copyText.ts'
import { Notice } from './Notice.tsx'
import { PageHeader } from './PageHeader.tsx'
import { Rows } from './Rows.tsx'
import { loadChoices, saveMarks, saveProject, watchMarksInOtherTabs } from './savedChoices.ts'
import { Thread } from './Thread.tsx'
import { UncheckedThreads } from './UncheckedThreads.tsx'
import { useFocus } from './useFocus.ts'
import { useSteadyRow } from './useSteadyRow.ts'
import { useWideScreen } from './useWideScreen.ts'

type OpenQuestionsProps = { list: PageList; drafts: PageDrafts }

export const OpenQuestions = ({ list, drafts }: OpenQuestionsProps) => {
  const [state, setState] = useState(() => openPage(list, loadChoices()))
  const [isSaved, setIsSaved] = useState(true)
  const isWide = useWideScreen()
  const view = useMemo(() => viewPage(list, state, drafts), [list, state, drafts])
  const { marks, project } = state

  const rememberRowPlaces = useSteadyRow(state.selectedId, isWide)
  const changeState = useCallback(
    (change: (current: PageState) => PageState) => {
      rememberRowPlaces()
      setState(change)
    },
    [rememberRowPlaces],
  )

  useEffect(() => setIsSaved(saveMarks(writeMarks(marks))), [marks])
  useEffect(() => void saveProject(project), [project])
  useEffect(
    () => watchMarksInOtherTabs((savedMarks) => changeState((current) => adoptSavedMarks(list, current, savedMarks))),
    [list, changeState],
  )
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') changeState(closeThread)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [changeState])
  useFocus(state, isWide)

  const select = (id: string) => changeState((current) => selectRow(current, id))
  const mark = (id: string, change: Mark | null) => changeState((current) => changeQuestion(list, current, id, change))
  const showProject = (name: string | null) => changeState((current) => chooseProject(list, current, name))

  const copy = async (requestId: string, { id, text }: DraftMessageView) => {
    const outcome = await copyText(text)
    changeState((current) => rememberCopy(current, { requestId, messageId: id, outcome }))
  }

  const { thread } = view
  const openThread = thread && (
    <Thread
      key={thread.id}
      thread={thread}
      isScrollable={isWide}
      isNaming={state.isNaming}
      onStartNaming={() => changeState(startNaming)}
      onStopNaming={() => changeState(stopNaming)}
      onMark={(change) => mark(thread.id, change)}
      onCopy={(message) => copy(thread.id, message)}
      onClose={() => changeState(closeThread)}
    />
  )
  const threadInList = isWide ? null : openThread
  const isBesideThread = isWide && thread !== null
  const notice = (
    <Notice
      notice={view.notice}
      onUndo={() => changeState((current) => undoLastChange(list, current))}
      onDismiss={() => changeState(dismissNotice)}
    />
  )

  return (
    <div className={isBesideThread ? 'page page-with-thread' : 'page'}>
      {!isBesideThread && notice}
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
          <>
            <p className="section-note list-note">Select a question to read its email and clear it.</p>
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
          </>
        )}
        <UncheckedThreads threads={view.notChecked} onSelect={select} openThread={threadInList} />
        <ClearedQuestions questions={view.cleared} onPutBack={(id) => mark(id, null)} />
      </main>
      {isWide && openThread}
      {isBesideThread && notice}
    </div>
  )
}

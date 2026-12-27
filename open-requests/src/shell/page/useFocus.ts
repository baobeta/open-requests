import { useEffect, useRef } from 'react'
import type { PageState } from '../../core/pageState.ts'
import { findQuestion } from './findQuestion.ts'
import { findRow } from './findRow.ts'

const hasLostFocus = () => document.activeElement === document.body

export const useFocus = ({ selectedId, marks, project, isNaming, lastChange }: PageState, isWide: boolean) => {
  const previous = useRef({ selectedId, marks, project, isNaming, lastChange })

  useEffect(() => {
    const {
      selectedId: previousId,
      marks: previousMarks,
      project: previousProject,
      isNaming: wasNaming,
      lastChange: previousChange,
    } = previous.current
    previous.current = { selectedId, marks, project, isNaming, lastChange }
    const hasNewThread = selectedId !== null && (selectedId !== previousId || marks !== previousMarks)
    if (hasNewThread) {
      document.querySelector<HTMLElement>('[data-thread-title]')?.focus({ preventScroll: true })
      findRow(selectedId)?.scrollIntoView({ block: isWide ? 'nearest' : 'start' })
      if (isWide) findQuestion()?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (wasNaming && !isNaming && hasLostFocus())
      document.querySelector<HTMLElement>('[data-start-naming]')?.focus({ preventScroll: true })
    const isNoticeDismissed = previousChange !== null && lastChange === null && marks === previousMarks
    const wasUsed = previousId !== null || marks !== previousMarks || project !== previousProject || isNoticeDismissed
    if (wasUsed && hasLostFocus())
      (findRow(previousId) ?? document.querySelector<HTMLElement>('[data-page-title]'))?.focus({
        preventScroll: isNoticeDismissed,
      })
  }, [selectedId, marks, project, isNaming, lastChange, isWide])
}

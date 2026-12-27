import { useEffect, useRef } from 'react'
import type { PageState } from '../../core/pageState.ts'

const findRow = (id: string | null): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('[data-row]')].find(({ dataset }) => dataset.row === id)

const hasLostFocus = () => document.activeElement === document.body

export const useFocus = ({ selectedId, marks, project, lastChange }: PageState, isWide: boolean) => {
  const previous = useRef({ selectedId, marks })

  useEffect(() => {
    const { selectedId: previousId, marks: previousMarks } = previous.current
    previous.current = { selectedId, marks }
    const hasNewThread = selectedId !== null && (selectedId !== previousId || marks !== previousMarks)
    if (hasNewThread) {
      document.querySelector<HTMLElement>('[data-thread-title]')?.focus({ preventScroll: true })
      findRow(selectedId)?.scrollIntoView({ block: isWide ? 'nearest' : 'start' })
      if (isWide) document.querySelector('mark')?.scrollIntoView({ block: 'nearest' })
      return
    }
    const wasUsed = previousId !== null || marks !== previousMarks
    if (wasUsed && hasLostFocus())
      (findRow(previousId) ?? document.querySelector<HTMLElement>('[data-page-title]'))?.focus()
  }, [selectedId, marks, project, lastChange, isWide])
}

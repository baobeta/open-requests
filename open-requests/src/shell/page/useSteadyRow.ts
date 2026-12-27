import { useCallback, useLayoutEffect, useRef } from 'react'
import { findRow } from './findRow.ts'

const measureRowTops = (): Map<string | undefined, number> =>
  new Map(
    [...document.querySelectorAll<HTMLElement>('[data-row]')].map((row) => [
      row.dataset.row,
      row.getBoundingClientRect().top,
    ]),
  )

export const useSteadyRow = (selectedId: string | null, isWide: boolean): (() => void) => {
  const isBesideThread = isWide && selectedId !== null
  const previous = useRef({ selectedId, isBesideThread })
  const topsBeforeChange = useRef<ReturnType<typeof measureRowTops>>(new Map())

  useLayoutEffect(() => {
    const { selectedId: previousId, isBesideThread: wasBesideThread } = previous.current
    const row = findRow(selectedId ?? previousId)
    const topBefore = topsBeforeChange.current.get(row?.dataset.row)
    previous.current = { selectedId, isBesideThread }
    topsBeforeChange.current = new Map()
    if (!row || topBefore === undefined || isBesideThread === wasBesideThread) return
    window.scrollBy({ top: row.getBoundingClientRect().top - topBefore, behavior: 'instant' })
  })

  return useCallback(() => {
    topsBeforeChange.current = measureRowTops()
  }, [])
}

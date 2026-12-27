import { useEffect, useState } from 'react'
import { findQuestion } from './findQuestion.ts'

export const useIsQuestionOffScreen = (): boolean => {
  const [isOffScreen, setIsOffScreen] = useState(false)

  useEffect(() => {
    const question = findQuestion()
    if (!question) return
    const actionsHeight = document.querySelector<HTMLElement>('.actions')?.offsetHeight ?? 0
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsOffScreen(entry !== undefined && entry.intersectionRatio < 1)
        observer.disconnect()
      },
      { rootMargin: `0px 0px -${actionsHeight}px 0px` },
    )
    observer.observe(question)
    return () => observer.disconnect()
  }, [])

  return isOffScreen
}

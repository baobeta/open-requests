import type { MarkedText } from '../../core/highlight.ts'

export const TextWithMark = ({ before, question, after }: MarkedText) => (
  <>
    {before}
    {question && <mark>{question}</mark>}
    {after}
  </>
)

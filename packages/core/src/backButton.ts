export type BackSituation = { isListCovered: boolean; hasOwnStep: boolean }

export type HistoryStep = 'add-step' | 'remove-step' | null

export type AfterBack = 'close-question' | 'add-step' | null

export const decideHistoryStep = ({ isListCovered, hasOwnStep }: BackSituation): HistoryStep => {
  if (isListCovered === hasOwnStep) return null
  return isListCovered ? 'add-step' : 'remove-step'
}

export const decideAfterBack = ({
  isListCovered,
  hasOwnStep,
  isRemovedByPage,
}: BackSituation & { isRemovedByPage: boolean }): AfterBack => {
  if (!isListCovered || hasOwnStep) return null
  return isRemovedByPage ? 'add-step' : 'close-question'
}

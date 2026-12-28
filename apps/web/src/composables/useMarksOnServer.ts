import { useWindowFocus } from '@vueuse/core'
import { watch, type Ref } from 'vue'
import { MARKS_PATH } from '@open-requests/core/localServer'
import { readLoadedMarks, readMarkAnswer, writeMarkWish } from '@open-requests/core/markMessages'
import {
  adoptAnswer,
  adoptLoadedMarks,
  chooseMarkToSend,
  sendFailedSavesAgain,
  type MarksOnPage,
  type MarkToSend,
} from '@open-requests/core/pageMarks'
import { askServer, sendChange, type ShownPerson } from './useServer.ts'

const sendMark = async (personId: ShownPerson, { itemId, ...wish }: MarkToSend) =>
  readMarkAnswer(
    await sendChange(MARKS_PATH, personId, writeMarkWish({ questionId: itemId, ...wish })),
    personId !== null,
  )

const loadMarks = async (personId: ShownPerson) =>
  readLoadedMarks(await askServer(MARKS_PATH, personId), personId !== null)

export const useMarksOnServer = (
  personId: ShownPerson,
  page: Readonly<Ref<MarksOnPage>>,
  change: (decide: (page: MarksOnPage) => MarksOnPage) => void,
) => {
  const isWindowUsed = useWindowFocus()
  let isTalking = false
  let mustLoad = false

  const loadAndShow = async () => {
    mustLoad = false
    const loaded = await loadMarks(personId)
    change((current) => adoptLoadedMarks(current, loaded))
  }

  const sendAndShow = async (mark: MarkToSend) => {
    const answer = await sendMark(personId, mark)
    change((current) => adoptAnswer(current, mark, answer))
  }

  const talkToServer = async () => {
    if (isTalking) return
    isTalking = true
    let unsent = chooseMarkToSend(page.value)
    while (mustLoad || unsent) {
      await (unsent && !mustLoad ? sendAndShow(unsent) : loadAndShow())
      unsent = chooseMarkToSend(page.value)
    }
    isTalking = false
  }

  watch(page, talkToServer, { immediate: true })
  watch(isWindowUsed, (isUsed) => {
    mustLoad = isUsed
    if (isUsed) void talkToServer()
  })

  const tryAgain = () => {
    mustLoad = true
    change(sendFailedSavesAgain)
    void talkToServer()
  }

  return { tryAgain }
}

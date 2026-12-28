import { useFetch, useWindowFocus } from '@vueuse/core'
import { watch, type Ref } from 'vue'
import { MARKS_PATH } from '@open-requests/core/localServer'
import { readLoadedMarks, readMarkAnswer, writeMarkWish } from '@open-requests/core/markMessages'
import {
  adoptAnswer,
  adoptLoadedMarks,
  chooseMarkToSend,
  type MarksOnPage,
  type MarkToSend,
} from '@open-requests/core/pageMarks'

const sendMark = async ({ itemId, ...wish }: MarkToSend) => {
  const { data, statusCode } = await useFetch(MARKS_PATH, {
    ...writeMarkWish({ questionId: itemId, ...wish }),
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
  }).text()
  return readMarkAnswer({ status: statusCode.value, text: data.value })
}

const loadMarks = async () => {
  const { data, statusCode } = await useFetch(MARKS_PATH).text()
  return readLoadedMarks({ status: statusCode.value, text: data.value })
}

export const useMarksOnServer = (
  page: Readonly<Ref<MarksOnPage>>,
  change: (decide: (page: MarksOnPage) => MarksOnPage) => void,
) => {
  const isWindowUsed = useWindowFocus()
  let isTalking = false
  let mustLoad = false

  const loadAndShow = async () => {
    mustLoad = false
    const loaded = await loadMarks()
    change((current) => adoptLoadedMarks(current, loaded))
  }

  const sendAndShow = async (mark: MarkToSend) => {
    const answer = await sendMark(mark)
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
}

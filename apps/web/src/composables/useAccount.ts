import {
  useDocumentVisibility,
  useIdle,
  useIntervalFn,
  useNow,
  useTimeoutFn,
  useUrlSearchParams,
  useWindowFocus,
} from '@vueuse/core'
import { computed, shallowRef, watch } from 'vue'
import {
  adoptAccount,
  adoptDeletion,
  adoptFetchStart,
  adoptSignOut,
  chooseListToLoad,
  endSession,
  isDeletionUnclear,
  isFetchUnclear,
  mayAskNow,
  mustAskAgain,
  mustLookNowAndThen,
  startAccount,
  startDeletion,
  type AccountState,
  type SignInInAddress,
} from '@open-requests/core/accountState'
import { buildAccountView, PERMISSION_IN_ADDRESS, REFUSAL_IN_ADDRESS } from '@open-requests/core/accountView'
import { ACCOUNT_PATH, FETCH_PATH, OTHER_PERSON, SESSION_PATH, SIGN_OUT_PATH } from '@open-requests/core/localServer'
import type { ServerAnswer } from '@open-requests/core/markMessages'
import { askServer, onOtherPerson, onSessionEnd, sendChange } from './useServer.ts'

const PAUSE_BETWEEN_QUESTIONS_IN_MILLISECONDS = 2_000
const PAUSE_BETWEEN_LOOKS_IN_MILLISECONDS = 60_000
const TIME_WITHOUT_USE_IN_MILLISECONDS = 5 * 60_000
const PAUSE_BETWEEN_CLOCK_TIMES_IN_MILLISECONDS = 30_000

const takeSignInFromAddress = (): SignInInAddress => {
  const address = useUrlSearchParams('history')
  const take = (name: string): string | null => {
    const code = address[name]
    delete address[name]
    return typeof code === 'string' ? code : null
  }
  return { refusal: take(REFUSAL_IN_ADDRESS), permission: take(PERMISSION_IN_ADDRESS) }
}

export const useAccount = () => {
  const state = shallowRef(startAccount(takeSignInFromAddress()))
  const now = useNow({ scheduler: (update) => useIntervalFn(update, PAUSE_BETWEEN_CLOCK_TIMES_IN_MILLISECONDS) })
  const visibility = useDocumentVisibility()
  const { idle: isUnused } = useIdle(TIME_WITHOUT_USE_IN_MILLISECONDS)
  const use = computed(() => ({ isVisible: visibility.value === 'visible', isUsed: !isUnused.value }))
  const isInUse = computed(() => use.value.isVisible && use.value.isUsed)
  let latestChange = 0

  const { start: askLater, stop: stopAsking } = useTimeoutFn(
    () => {
      if (mayAskNow(state.value, use.value)) void load()
    },
    PAUSE_BETWEEN_QUESTIONS_IN_MILLISECONDS,
    { immediate: false },
  )

  const change = (decide: (state: AccountState) => AccountState) => {
    latestChange += 1
    state.value = decide(state.value)
    if (mustAskAgain(state.value)) askLater()
    else stopAsking()
  }

  const load = async (wasClickRefused = false) => {
    if (state.value.isDeleting && !wasClickRefused) return
    const changeBefore = latestChange
    const { text } = await askServer(SESSION_PATH, null)
    if (latestChange === changeBefore) change((current) => adoptAccount(current, text, wasClickRefused))
  }

  const readShownPerson = () => (state.value.answer?.outcome === 'signed-in' ? state.value.answer.personId : null)

  const send = async (
    path: string,
    method: 'POST' | 'DELETE',
    adopt: (state: AccountState, answer: ServerAnswer) => AccountState,
  ) => {
    const answer = await sendChange(path, readShownPerson(), { method })
    if (answer.status === OTHER_PERSON.status) return
    change((current) => adopt(current, answer))
  }

  const fetchEmails = async () => {
    await send(FETCH_PATH, 'POST', (current, { text }) => adoptFetchStart(current, text))
    if (isFetchUnclear(state.value)) await load()
  }

  const deleteEverything = async () => {
    if (state.value.isDeleting) return
    change(startDeletion)
    await send(ACCOUNT_PATH, 'DELETE', adoptDeletion)
    if (isDeletionUnclear(state.value)) await load()
  }

  onSessionEnd(() => change(endSession))
  onOtherPerson(({ wasClickRefused }) => load(wasClickRefused))
  useIntervalFn(() => {
    if (isInUse.value && mustLookNowAndThen(state.value)) void load()
  }, PAUSE_BETWEEN_LOOKS_IN_MILLISECONDS)
  watch([useWindowFocus(), isInUse], ([hasFocus, isUsed], [hadFocus, wasUsed]) => {
    if ((hasFocus && !hadFocus) || (isUsed && !wasUsed)) void load()
  })

  return {
    view: computed(() => buildAccountView(state.value, now.value)),
    listToLoad: computed(() => chooseListToLoad(state.value)),
    load: () => load(),
    fetchEmails,
    signOut: () => send(SIGN_OUT_PATH, 'POST', (current, { text }) => adoptSignOut(current, text)),
    deleteEverything,
  }
}

import { useIntervalFn, useNow, useTimeoutFn, useUrlSearchParams } from '@vueuse/core'
import { computed, onScopeDispose, shallowRef } from 'vue'
import {
  adoptAccount,
  adoptDeletion,
  adoptFetchStart,
  adoptSignOut,
  chooseListToLoad,
  endSession,
  mustAskAgain,
  startAccount,
  type AccountState,
  type SignInInAddress,
} from '@open-requests/core/accountState'
import { buildAccountView, PERMISSION_IN_ADDRESS, REFUSAL_IN_ADDRESS } from '@open-requests/core/accountView'
import { ACCOUNT_PATH, FETCH_PATH, SESSION_PATH, SIGN_OUT_PATH } from '@open-requests/core/localServer'
import { askServer, onSessionEnd, sendChange } from './useServer.ts'

const PAUSE_BETWEEN_QUESTIONS_IN_MILLISECONDS = 2_000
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
  let latestChange = 0

  const { start: askLater, stop: stopAsking } = useTimeoutFn(
    () => void load(),
    PAUSE_BETWEEN_QUESTIONS_IN_MILLISECONDS,
    { immediate: false },
  )

  const change = (decide: (state: AccountState) => AccountState) => {
    latestChange += 1
    state.value = decide(state.value)
    if (mustAskAgain(state.value)) askLater()
    else stopAsking()
  }

  const load = async () => {
    const changeBefore = latestChange
    const { text } = await askServer(SESSION_PATH)
    if (latestChange === changeBefore) change((current) => adoptAccount(current, text))
  }

  const send = async (
    path: string,
    method: 'POST' | 'DELETE',
    adopt: (state: AccountState, text: string | null) => AccountState,
  ) => {
    const { text } = await sendChange(path, { method })
    change((current) => adopt(current, text))
  }

  onScopeDispose(onSessionEnd(() => change(endSession)).off)

  return {
    view: computed(() => buildAccountView(state.value, now.value)),
    listToLoad: computed(() => chooseListToLoad(state.value)),
    load,
    fetchEmails: () => send(FETCH_PATH, 'POST', adoptFetchStart),
    signOut: () => send(SIGN_OUT_PATH, 'POST', adoptSignOut),
    deleteEverything: () => send(ACCOUNT_PATH, 'DELETE', adoptDeletion),
  }
}

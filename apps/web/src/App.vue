<script setup lang="ts">
import { useTimeout } from '@vueuse/core'
import { ref, watch } from 'vue'
import { SERVER_NOT_REACHED } from '@open-requests/core/pageView'
import LoadingMessage from './components/LoadingMessage.vue'
import MailboxPage from './components/MailboxPage.vue'
import SignInScreen from './components/SignInScreen.vue'
import WaitingForList from './components/WaitingForList.vue'
import { useAccount } from './composables/useAccount.ts'
import { focusSignInTitle } from './composables/useSteadyFocus.ts'

const TIME_BEFORE_LOADING_SHOWS_IN_MILLISECONDS = 400

const { view, listToLoad, load, fetchEmails, signOut, deleteEverything } = useAccount()
const isSlow = useTimeout(TIME_BEFORE_LOADING_SHOWS_IN_MILLISECONDS)
const mustFocusList = ref(false)

const tryAgain = async () => {
  mustFocusList.value = true
  await load()
}

watch(
  () => view.value.screen,
  (screen, screenBefore) => {
    if (screen === 'sign-in' && screenBefore !== 'loading') focusSignInTitle()
  },
  { flush: 'post' },
)

void load()
</script>

<template>
  <WaitingForList v-if="view.screen === 'loading'" :is-slow="isSlow" class="min-h-dvh" />
  <LoadingMessage
    v-else-if="view.screen === 'failed'"
    :message="SERVER_NOT_REACHED"
    class="min-h-dvh"
    @try-again="tryAgain"
  />
  <SignInScreen v-else-if="view.screen === 'sign-in'" :about="view.about" :notes="view.notes" />
  <MailboxPage
    v-else-if="view.screen === 'before-first-fetch' || view.screen === 'list'"
    :key="view.account?.personId"
    :view="view"
    :list-to-load="listToLoad"
    :must-focus-list="mustFocusList"
    :is-slow="isSlow"
    @fetch-emails="fetchEmails"
    @sign-out="signOut"
    @delete-everything="deleteEverything"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { LOADING, LOADING_FAILED } from '@open-requests/core/pageView'
import LoadingMessage from './components/LoadingMessage.vue'
import MailboxPage from './components/MailboxPage.vue'
import SignInScreen from './components/SignInScreen.vue'
import { useAccount } from './composables/useAccount.ts'

const { view, listToLoad, load, fetchEmails, signOut, deleteEverything } = useAccount()
const mustFocusList = ref(false)

const tryAgain = async () => {
  mustFocusList.value = true
  await load()
}

void load()
</script>

<template>
  <LoadingMessage v-if="view.screen === 'loading'" :message="LOADING" is-loading />
  <LoadingMessage v-else-if="view.screen === 'failed'" :message="LOADING_FAILED" @try-again="tryAgain" />
  <SignInScreen v-else-if="view.screen === 'sign-in'" :notes="view.notes" />
  <MailboxPage
    v-else-if="view.screen === 'before-first-fetch' || view.screen === 'list'"
    :key="view.account?.personId"
    :view="view"
    :list-to-load="listToLoad"
    :must-focus-list="mustFocusList"
    @fetch-emails="fetchEmails"
    @sign-out="signOut"
    @delete-everything="deleteEverything"
  />
</template>

<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import { nextTick, watch } from 'vue'
import type { AccountView } from '@open-requests/core/accountView'
import { LOADING, LOADING_FAILED } from '@open-requests/core/pageView'
import AccountMenu from './components/AccountMenu.vue'
import AccountNotes from './components/AccountNotes.vue'
import BeforeFirstFetch from './components/BeforeFirstFetch.vue'
import LoadingMessage from './components/LoadingMessage.vue'
import OpenRequests from './components/OpenRequests.vue'
import SignInScreen from './components/SignInScreen.vue'
import { useAccount } from './composables/useAccount.ts'
import { usePageData } from './composables/usePageData.ts'
import { focusListTitle } from './composables/useSteadyFocus.ts'

const { view, listToLoad, load: loadAccount, fetchEmails, signOut, deleteEverything } = useAccount()
const { isLoading, data, load, clear } = usePageData()
const [DefineAccount, Account] = createReusableTemplate<{ account: AccountView }>()

let latestLoading = Promise.resolve()

const loadList = () => {
  latestLoading = listToLoad.value === null ? clear() : load()
}

watch(listToLoad, loadList, { flush: 'sync' })
void loadAccount()

const tryAgain = async () => {
  if (listToLoad.value === null) await loadAccount()
  else loadList()
  await latestLoading
  await nextTick()
  focusListTitle()
}
</script>

<template>
  <DefineAccount v-slot="{ account }">
    <AccountMenu
      :account="account"
      @fetch-emails="fetchEmails"
      @sign-out="signOut"
      @delete-everything="deleteEverything"
    />
  </DefineAccount>
  <SignInScreen v-if="view.screen === 'sign-in'" :notes="view.notes" />
  <BeforeFirstFetch
    v-else-if="view.screen === 'before-first-fetch'"
    :message="view.message"
    :account="view.account"
    @fetch-emails="fetchEmails"
  >
    <Account :account="view.account" />
  </BeforeFirstFetch>
  <OpenRequests v-else-if="view.screen === 'list' && data" :data="data">
    <template v-if="view.account" #account><Account :account="view.account" /></template>
    <template v-if="view.account" #account-notes><AccountNotes :account="view.account" /></template>
  </OpenRequests>
  <LoadingMessage v-else-if="isLoading || view.screen === 'loading'" :message="LOADING" is-loading />
  <LoadingMessage v-else :message="LOADING_FAILED" @try-again="tryAgain" />
</template>

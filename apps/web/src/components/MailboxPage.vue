<script setup lang="ts">
import { nextTick, watch } from 'vue'
import type { ScreenView } from '@open-requests/core/accountView'
import { LOADING, LOADING_FAILED } from '@open-requests/core/pageView'
import { usePageData } from '../composables/usePageData.ts'
import { focusListTitle } from '../composables/useSteadyFocus.ts'
import AccountMenu from './AccountMenu.vue'
import AccountNotes from './AccountNotes.vue'
import BeforeFirstFetch from './BeforeFirstFetch.vue'
import LoadingMessage from './LoadingMessage.vue'
import OpenRequests from './OpenRequests.vue'

const { view, listToLoad, mustFocusList } = defineProps<{
  view: Extract<ScreenView, { screen: 'before-first-fetch' | 'list' }>
  listToLoad: string | null
  mustFocusList: boolean
}>()
const emit = defineEmits<{ fetchEmails: []; signOut: []; deleteEverything: [] }>()

const personId = view.account?.personId ?? null
const { isLoading, data, load } = usePageData(personId)

const loadAndFocus = async () => {
  await load()
  await nextTick()
  focusListTitle()
}

watch(
  () => listToLoad,
  (list, listBefore) => {
    if (list !== null) void (listBefore === undefined && mustFocusList ? loadAndFocus() : load())
  },
  { immediate: true, flush: 'sync' },
)
</script>

<template>
  <BeforeFirstFetch
    v-if="view.screen === 'before-first-fetch'"
    :message="view.message"
    :account="view.account"
    @fetch-emails="emit('fetchEmails')"
  >
    <AccountMenu
      :account="view.account"
      @fetch-emails="emit('fetchEmails')"
      @sign-out="emit('signOut')"
      @delete-everything="emit('deleteEverything')"
    />
  </BeforeFirstFetch>
  <OpenRequests v-else-if="data" :person-id="personId" :data="data" @fetch-emails="emit('fetchEmails')">
    <template v-if="view.account" #account>
      <AccountMenu
        :account="view.account"
        @fetch-emails="emit('fetchEmails')"
        @sign-out="emit('signOut')"
        @delete-everything="emit('deleteEverything')"
      />
    </template>
    <template v-if="view.account" #account-notes><AccountNotes :account="view.account" /></template>
  </OpenRequests>
  <LoadingMessage v-else-if="isLoading" :message="LOADING" is-loading />
  <LoadingMessage v-else :message="LOADING_FAILED" @try-again="loadAndFocus" />
</template>

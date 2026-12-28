<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import { computed, nextTick, watch } from 'vue'
import type { ScreenView } from '@open-requests/core/accountView'
import { describeListProblem } from '@open-requests/core/pageView'
import { usePageData } from '../composables/usePageData.ts'
import { focusListTitle } from '../composables/useSteadyFocus.ts'
import AccountMenu from './AccountMenu.vue'
import AccountNotes from './AccountNotes.vue'
import BeforeFirstFetch from './BeforeFirstFetch.vue'
import FetchButton from './FetchButton.vue'
import LoadingMessage from './LoadingMessage.vue'
import NoteBox from './NoteBox.vue'
import OpenRequests from './OpenRequests.vue'
import PageButton from './PageButton.vue'
import PageFrame from './PageFrame.vue'
import WaitingForList from './WaitingForList.vue'

const { view, listToLoad, mustFocusList } = defineProps<{
  view: Extract<ScreenView, { screen: 'before-first-fetch' | 'list' }>
  listToLoad: string | null
  mustFocusList: boolean
  isSlow: boolean
}>()
const emit = defineEmits<{ fetchEmails: []; signOut: []; deleteEverything: [] }>()

const personId = view.account?.personId ?? null
const { isLoading, data, failedAnswer, load } = usePageData(personId)

const problem = computed(
  () =>
    failedAnswer.value &&
    describeListProblem(failedAnswer.value, { account: view.account, hasList: data.value !== null }),
)

const [DefineAccount, Account] = createReusableTemplate()
const [DefineProblemAction, ProblemAction] = createReusableTemplate()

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
  <DefineAccount>
    <AccountMenu
      v-if="view.account"
      :account="view.account"
      @fetch-emails="emit('fetchEmails')"
      @sign-out="emit('signOut')"
      @delete-everything="emit('deleteEverything')"
    />
  </DefineAccount>
  <DefineProblemAction>
    <FetchButton
      v-if="problem?.action === 'fetch-emails'"
      :account="view.account"
      @fetch-emails="emit('fetchEmails')"
    />
    <PageButton v-else-if="problem?.action === 'try-again'" kind="main" class="w-fit" @click="loadAndFocus">
      Try again
    </PageButton>
  </DefineProblemAction>
  <OpenRequests
    v-if="view.screen === 'list' && data"
    :person-id="personId"
    :data="data"
    :account="view.account"
    @fetch-emails="emit('fetchEmails')"
  >
    <template #account><Account /></template>
    <template #account-notes>
      <template v-if="problem">
        <NoteBox :note="problem" class="max-w-xl" role="alert" is-warning />
        <ProblemAction />
      </template>
      <AccountNotes v-if="view.account" :account="view.account" @fetch-emails="emit('fetchEmails')" />
    </template>
  </OpenRequests>
  <PageFrame v-else :view="null">
    <template #account><Account /></template>
    <BeforeFirstFetch
      v-if="view.screen === 'before-first-fetch'"
      :message="view.message"
      :account="view.account"
      @fetch-emails="emit('fetchEmails')"
    />
    <WaitingForList v-else-if="isLoading || !problem" :is-slow="isSlow" />
    <LoadingMessage
      v-else
      :message="problem"
      :help="problem.help"
      :is-loading="view.account?.isFetching"
      @try-again="loadAndFocus"
    >
      <AccountNotes v-if="view.account" :account="view.account" @fetch-emails="emit('fetchEmails')" />
      <ProblemAction />
    </LoadingMessage>
  </PageFrame>
</template>

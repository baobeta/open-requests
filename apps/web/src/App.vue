<script setup lang="ts">
import { nextTick } from 'vue'
import { LOADING, LOADING_FAILED } from '@open-requests/core/pageView'
import LoadingMessage from './components/LoadingMessage.vue'
import OpenRequests from './components/OpenRequests.vue'
import { usePageData } from './composables/usePageData.ts'
import { focusListTitle } from './composables/useSteadyFocus.ts'

const { isLoading, list, drafts, savedMarks, loadAgain } = usePageData()

const tryAgain = async () => {
  await loadAgain()
  await nextTick()
  focusListTitle()
}
</script>

<template>
  <OpenRequests v-if="list" :list="list" :drafts="drafts" :saved-marks="savedMarks" />
  <LoadingMessage v-else-if="isLoading" :message="LOADING" is-loading />
  <LoadingMessage v-else :message="LOADING_FAILED" @try-again="tryAgain" />
</template>

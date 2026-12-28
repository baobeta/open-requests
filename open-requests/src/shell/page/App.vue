<script setup lang="ts">
import { LOADING, LOADING_FAILED } from '../../core/pageView.ts'
import LoadingMessage from './components/LoadingMessage.vue'
import OpenRequests from './components/OpenRequests.vue'
import { usePageData } from './composables/usePageData.ts'

const { isLoading, list, drafts, loadAgain } = usePageData()
</script>

<template>
  <OpenRequests v-if="list" :list="list" :drafts="drafts" />
  <LoadingMessage v-else-if="isLoading" :message="LOADING" is-loading />
  <LoadingMessage v-else :message="LOADING_FAILED" @try-again="loadAgain" />
</template>

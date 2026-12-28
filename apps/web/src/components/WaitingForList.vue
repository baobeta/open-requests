<script setup lang="ts">
import { LOADING } from '@open-requests/core/pageView'
import LoadingMessage from './LoadingMessage.vue'

defineProps<{ isSlow: boolean }>()
</script>

<template>
  <LoadingMessage v-if="isSlow" :message="LOADING" is-loading />
  <main v-else aria-busy="true" class="flex-1" />
</template>

<script setup lang="ts">
import type { Place } from '../../../core/pageState.ts'
import type { EmptyView } from '../../../core/pageView.ts'
import PageButton from './PageButton.vue'

defineProps<{ empty: EmptyView }>()
const emit = defineEmits<{ goTo: [place: Partial<Place>] }>()
</script>

<template>
  <div class="grid justify-items-start gap-4 rounded-md bg-surface px-6 py-8">
    <p class="max-w-md text-lead text-balance">{{ empty.text }}</p>
    <PageButton v-if="empty.action" kind="main" @click="emit('goTo', empty.action.place)">
      {{ empty.action.label }}
    </PageButton>
  </div>
</template>

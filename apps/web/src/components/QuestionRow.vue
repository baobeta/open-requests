<script setup lang="ts">
import type { QuestionRow } from '@open-requests/core/pageView'
import StepSign from './StepSign.vue'

defineProps<{ row: QuestionRow }>()
</script>

<template>
  <span class="grid grid-cols-[3.25rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 lg:grid-cols-[3.75rem_minmax(0,1fr)_auto]">
    <span v-if="row.wait" class="row-span-2 self-start lg:row-span-1 lg:self-center">
      <span class="block text-count font-bold tabular-nums">{{ row.wait.amount }}</span>
      <span class="block text-detail">{{ row.wait.unit }}</span>
    </span>
    <span class="col-start-2 min-w-0">
      <span class="line-clamp-2 text-lead font-semibold wrap-anywhere first-letter:uppercase lg:line-clamp-1">
        {{ row.question }}
      </span>
      <span class="block truncate text-quiet-ink">{{ row.person }}</span>
      <span v-if="row.note" class="block text-detail font-semibold text-warning-ink">{{ row.note }}</span>
    </span>
    <StepSign v-if="row.status" :status="row.status" class="col-start-2 lg:col-start-3 lg:min-w-40" />
    <span
      class="col-span-full mt-1.5 block h-1 rounded-full"
      :class="row.isSelected ? 'bg-action' : 'bg-wait-line'"
      :style="{ width: `${row.waitShare * 100}%` }"
      aria-hidden="true"
    />
  </span>
</template>

<script setup lang="ts">
import type { RowView } from '@open-requests/core/pageView'
import SignBadge from './SignBadge.vue'

defineProps<{ row: RowView }>()
</script>

<template>
  <p class="flex items-baseline justify-between gap-4 text-caption text-quiet-ink">
    <span class="min-w-0 wrap-anywhere">
      <span class="font-semibold text-ink">{{ row.person }}</span
      ><template v-if="row.project">, {{ row.project }}</template>
    </span>
    <span v-if="row.wait" class="shrink-0 font-semibold" :class="{ 'text-long-wait': row.isLongWait }">
      {{ row.wait }}
    </span>
  </p>
  <p class="mt-0.5 line-clamp-3 font-medium text-pretty wrap-anywhere first-letter:uppercase">{{ row.text }}</p>
  <p v-if="row.signs.length > 0" class="mt-1.5 flex flex-wrap gap-1.5">
    <SignBadge v-for="sign in row.signs" :key="sign.text" :sign="sign" />
  </p>
</template>

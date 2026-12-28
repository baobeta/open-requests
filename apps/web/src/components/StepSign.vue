<script setup lang="ts">
import type { RowStatus } from '@open-requests/core/pageView'

defineProps<{ status: RowStatus }>()

const DOTS: Record<RowStatus['kind'], string> = {
  reply: 'border-action bg-action',
  ask: 'border-action bg-linear-to-r from-action from-50% to-transparent to-50%',
  nothing: 'border-action',
  waiting: 'border-quiet-ink bg-linear-to-r from-quiet-ink from-50% to-transparent to-50%',
  cleared: 'border-quiet-ink bg-quiet-ink',
  check: 'border-warning-ink',
}
</script>

<template>
  <span class="flex items-center gap-2.5 text-detail font-semibold">
    <span class="size-3 shrink-0 rounded-full border-2" :class="DOTS[status.kind]" aria-hidden="true" />
    <span class="min-w-0 wrap-anywhere">{{ status.label }}</span>
  </span>
</template>

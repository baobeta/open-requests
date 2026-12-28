<script setup lang="ts">
import type { MessageCard } from '@open-requests/core/draftView'
import PageButton from './PageButton.vue'

defineProps<{ card: MessageCard }>()
const emit = defineEmits<{ copy: [] }>()

const LOOKS: Record<MessageCard['kind'], string> = {
  'written-by-ai': 'bg-written-by-ai text-written-by-ai-ink',
  'nothing-prepared': 'bg-nothing-prepared text-ink',
}
</script>

<template>
  <section class="overflow-hidden rounded-lg border border-line bg-surface">
    <div class="flex flex-wrap items-baseline justify-between gap-x-5 px-5 py-2.5 text-detail" :class="LOOKS[card.kind]">
      <h3 class="font-semibold">{{ card.note }}</h3>
      <p v-if="card.step">{{ card.step }}</p>
    </div>
    <p class="flex flex-wrap items-baseline gap-x-3 border-b border-line px-5 py-3">
      <span class="text-detail text-quiet-ink">To</span>
      <strong class="text-lead font-bold">{{ card.receiver }}</strong>
      <span v-if="card.address" class="text-detail text-quiet-ink">{{ card.address }}</span>
    </p>
    <p v-if="card.copyNote" class="border-b border-line px-5 py-2.5 text-detail text-quiet-ink">{{ card.copyNote }}</p>
    <div class="px-5 pt-4 pb-5">
      <p class="text-lead leading-relaxed whitespace-pre-wrap">{{ card.text }}</p>
      <template v-if="card.copy">
        <PageButton kind="main" class="mt-4" :aria-label="card.copy.label" @click="emit('copy')">
          {{ card.copy.text }}
        </PageButton>
        <p role="status" :class="card.copy.outcome === 'failed' ? 'mt-2 text-detail font-semibold text-problem' : 'sr-only'">
          {{ card.copy.status }}
        </p>
      </template>
    </div>
  </section>
</template>

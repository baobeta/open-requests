<script setup lang="ts">
import type { DraftMessageView, DraftView } from '@open-requests/core/draftView'
import DraftMessage from './DraftMessage.vue'
import DraftSources from './DraftSources.vue'

defineProps<{ nextStep: DraftView }>()
const emit = defineEmits<{ copy: [message: DraftMessageView] }>()

const LOOKS: Record<DraftView['kind'], { card: string; heading: string; label: string }> = {
  reply: { card: 'border-reply-line', heading: 'bg-reply-ground', label: 'text-reply-ink' },
  ask: { card: 'border-ask-line', heading: 'bg-ask-ground', label: 'text-ask-ink' },
  person: { card: 'border-decide-line', heading: 'bg-decide-ground', label: 'text-decide-ink' },
}
</script>

<template>
  <section class="overflow-hidden rounded-xl border bg-surface" :class="LOOKS[nextStep.kind].card">
    <div class="px-4.5 pt-3.5 pb-4 wrap-anywhere" :class="LOOKS[nextStep.kind].heading">
      <p class="text-caption font-semibold" :class="LOOKS[nextStep.kind].label">{{ nextStep.label }}</p>
      <h3 class="mt-0.5 text-lead font-bold">{{ nextStep.title }}</h3>
      <p class="mt-1 text-detail">{{ nextStep.reason }}</p>
    </div>
    <ol v-if="nextStep.messages.length > 0" class="divide-y divide-line border-t border-line">
      <DraftMessage
        v-for="message in nextStep.messages"
        :key="message.messageId"
        :message="message"
        @copy="emit('copy', message)"
      />
    </ol>
    <DraftSources :sources="nextStep.sources" :note="nextStep.note" />
  </section>
</template>

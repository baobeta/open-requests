<script setup lang="ts">
import type { DraftView } from '@open-requests/core/draftView'
import type { MessagePart } from '@open-requests/core/pageState'
import DraftMessage from './DraftMessage.vue'
import DraftSources from './DraftSources.vue'

defineProps<{ nextStep: DraftView }>()
const emit = defineEmits<{ copy: [message: MessagePart, text: string] }>()

const LOOKS: Record<DraftView['kind'], { card: string; heading: string; label: string }> = {
  reply: { card: 'border-reply-line', heading: 'bg-reply-ground', label: 'bg-reply text-reply-ink' },
  ask: { card: 'border-ask-line', heading: 'bg-ask-ground', label: 'bg-ask text-ask-ink' },
  person: { card: 'border-decide-line', heading: 'bg-decide-ground', label: 'bg-decide text-decide-ink' },
}
</script>

<template>
  <section class="overflow-hidden rounded-xl border bg-surface" :class="LOOKS[nextStep.kind].card">
    <div class="px-4.5 pt-3.5 pb-4 wrap-anywhere" :class="LOOKS[nextStep.kind].heading">
      <p class="inline-block rounded-md px-2 py-0.5 text-caption font-semibold" :class="LOOKS[nextStep.kind].label">
        {{ nextStep.label }}
      </p>
      <h3 class="mt-1.5 text-lead font-bold">{{ nextStep.title }}</h3>
      <p class="mt-1 text-detail text-pretty">{{ nextStep.reason }}</p>
    </div>
    <ol v-if="nextStep.messages.length > 0" class="divide-y divide-line border-t border-line">
      <DraftMessage
        v-for="message in nextStep.messages"
        :key="message.messageId"
        :message="message"
        @copy="(part, text) => emit('copy', { messageId: message.messageId, part }, text)"
      />
    </ol>
    <DraftSources :sources="nextStep.sources" :note="nextStep.note" />
  </section>
</template>

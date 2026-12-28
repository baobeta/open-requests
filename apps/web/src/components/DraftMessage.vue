<script setup lang="ts">
import { Check, Copy } from '@lucide/vue'
import { computed } from 'vue'
import type { DraftMessageView } from '@open-requests/core/draftView'
import type { MessagePart } from '@open-requests/core/pageState'
import PageButton from './PageButton.vue'

const { message } = defineProps<{ message: DraftMessageView }>()
const emit = defineEmits<{ copy: [part: MessagePart['part'], text: string] }>()

const copyStatuses = computed(() => [
  { part: 'text', outcome: message.copyOutcome, status: message.copyStatus },
  { part: 'address', outcome: message.addressCopy.outcome, status: message.addressCopy.status },
])
</script>

<template>
  <li class="flex flex-wrap items-start gap-x-3 px-4.5 py-4">
    <span
      v-if="message.stepNumber"
      class="grid size-6 shrink-0 place-items-center rounded-full bg-ask-ink text-caption font-bold text-surface"
    >
      {{ message.stepNumber }}
    </span>
    <div class="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 wrap-anywhere">
      <h4 class="font-semibold">{{ message.heading }}</h4>
      <p class="flex max-w-full items-center text-caption text-quiet-ink">
        <span class="min-w-0">{{ message.details }}</span>
        <button
          type="button"
          class="-my-3 grid size-11 shrink-0 place-items-center rounded-lg text-action hover:bg-ground md:-my-2 md:size-8"
          :aria-label="message.addressCopy.label"
          :title="message.addressCopy.label"
          @click="emit('copy', 'address', message.addressCopy.address)"
        >
          <component :is="message.addressCopy.outcome === 'copied' ? Check : Copy" :size="14" aria-hidden="true" />
        </button>
      </p>
    </div>
    <PageButton kind="quiet" :aria-label="message.copyLabel" @click="emit('copy', 'text', message.text)">
      <component
        :is="message.copyOutcome === 'copied' ? Check : Copy"
        class="text-action"
        :size="15"
        aria-hidden="true"
      />
      {{ message.copyText }}
    </PageButton>
    <p
      v-for="{ part, outcome, status } in copyStatuses"
      :key="part"
      role="status"
      :class="outcome === 'failed' ? 'mt-2 w-full text-detail font-semibold text-long-wait' : 'sr-only'"
    >
      {{ status }}
    </p>
    <p v-if="message.copyNote" class="mt-3 w-full text-detail wrap-anywhere" :class="{ 'md:pl-9': message.stepNumber }">
      {{ message.copyNote }}
    </p>
    <p class="mt-3 w-full whitespace-pre-wrap wrap-anywhere" :class="{ 'md:pl-9': message.stepNumber }">
      {{ message.text }}
    </p>
  </li>
</template>

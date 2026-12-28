<script setup lang="ts">
import { Check, Copy } from '@lucide/vue'
import type { DraftMessageView } from '@open-requests/core/draftView'
import PageButton from './PageButton.vue'

defineProps<{ message: DraftMessageView }>()
const emit = defineEmits<{ copy: [] }>()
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
      <p class="text-caption text-quiet-ink">{{ message.details }}</p>
    </div>
    <PageButton kind="quiet" :aria-label="message.copyLabel" @click="emit('copy')">
      <component
        :is="message.copyOutcome === 'copied' ? Check : Copy"
        class="text-action"
        :size="15"
        aria-hidden="true"
      />
      {{ message.copyText }}
    </PageButton>
    <p
      role="status"
      :class="message.copyOutcome === 'failed' ? 'mt-2 w-full text-detail font-semibold text-long-wait' : 'sr-only'"
    >
      {{ message.copyStatus }}
    </p>
    <p
      v-if="message.copyNote"
      class="mt-3 w-full text-detail wrap-anywhere"
      :class="{ 'md:pl-9': message.stepNumber }"
    >
      {{ message.copyNote }}
    </p>
    <p class="mt-3 w-full whitespace-pre-wrap wrap-anywhere" :class="{ 'md:pl-9': message.stepNumber }">{{ message.text }}</p>
  </li>
</template>

<script setup lang="ts">
import type { EmailView } from '@open-requests/core/pageView'
import MarkedText from './MarkedText.vue'

defineProps<{ email: EmailView }>()
</script>

<template>
  <article
    class="rounded-xl border px-4.5 py-3.5 wrap-anywhere"
    :class="email.isOutside ? 'border-ground bg-ground' : 'border-line bg-surface'"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-x-4">
      <h4 class="font-semibold">{{ email.from }}</h4>
      <p class="text-caption text-quiet-ink">{{ email.sentOn }}</p>
    </div>
    <p class="text-caption text-quiet-ink">{{ email.details }}</p>
    <p class="text-caption text-quiet-ink">{{ email.recipients }}</p>
    <p class="mt-3 whitespace-pre-wrap"><MarkedText :text="email.body" /></p>
  </article>
</template>

<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue'
import { useFocus } from '@vueuse/core'
import { useTemplateRef } from 'vue'
import type { Note } from '@open-requests/core/draftView'
import PageButton from './PageButton.vue'

defineProps<{ message: Note; isLoading?: boolean }>()
const emit = defineEmits<{ tryAgain: [] }>()

const tryAgainButton = useTemplateRef('try-again-button')
useFocus(tryAgainButton, { initialValue: true })
</script>

<template>
  <main class="grid min-h-dvh place-items-center p-6">
    <div class="max-w-md rounded-xl border border-line bg-surface px-8 py-7" :role="isLoading ? 'status' : 'alert'">
      <h1 class="flex items-center gap-2.5 text-heading font-bold">
        <LoaderCircle v-if="isLoading" class="text-action motion-safe:animate-spin" :size="22" aria-hidden="true" />
        {{ message.title }}
      </h1>
      <p class="mt-2 text-quiet-ink">{{ message.text }}</p>
      <PageButton v-if="!isLoading" ref="try-again-button" kind="main" class="mt-5" @click="emit('tryAgain')">
        Try again
      </PageButton>
    </div>
  </main>
</template>

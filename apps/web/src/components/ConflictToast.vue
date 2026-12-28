<script setup lang="ts">
import { ToastDescription, ToastProvider, ToastRoot, ToastTitle, ToastViewport } from 'reka-ui'
import type { ConflictView } from '@open-requests/core/pageView'

defineProps<{ conflict: ConflictView }>()
const emit = defineEmits<{ keepTheirs: []; chooseMine: [] }>()

const NO_TIME_LIMIT = Number.POSITIVE_INFINITY
const BUTTON_LOOK = 'min-h-11 rounded-lg border border-pine-ink px-3 font-semibold hover:bg-quiet-ink md:min-h-9'
</script>

<template>
  <ToastProvider :duration="NO_TIME_LIMIT" label="Two different choices" disable-swipe>
    <ToastRoot
      :key="`${conflict.title} ${conflict.question}`"
      open
      class="on-pine grid gap-2.5 rounded-xl bg-ink px-4 py-3 text-detail text-surface shadow-floating motion-safe:animate-appear"
      @update:open="emit('keepTheirs')"
    >
      <div class="min-w-0">
        <ToastTitle class="font-semibold wrap-anywhere">{{ conflict.title }}</ToastTitle>
        <ToastDescription class="text-caption text-pine-ink">
          <span class="block truncate first-letter:uppercase">{{ conflict.question }}</span>
          <span class="block wrap-anywhere">{{ conflict.mine }}</span>
        </ToastDescription>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" :class="BUTTON_LOOK" @click="emit('keepTheirs')">Keep theirs</button>
        <button type="button" :class="BUTTON_LOOK" @click="emit('chooseMine')">Use mine</button>
      </div>
    </ToastRoot>
    <ToastViewport label="Two different choices, press {hotkey} to go here" class="outline-none" />
  </ToastProvider>
</template>

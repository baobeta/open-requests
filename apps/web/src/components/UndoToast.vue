<script setup lang="ts">
import { Undo2, X } from '@lucide/vue'
import { ToastClose, ToastDescription, ToastProvider, ToastRoot, ToastTitle, ToastViewport } from 'reka-ui'
import type { PageView } from '@open-requests/core/pageView'
import { nameShortcutHere } from '../composables/useShortcuts.ts'

defineProps<{ notice: NonNullable<PageView['notice']> }>()
const emit = defineEmits<{ undo: []; dismiss: [] }>()

const shortcut = nameShortcutHere('undo')
const NO_TIME_LIMIT = Number.POSITIVE_INFINITY
</script>

<template>
  <ToastProvider :duration="NO_TIME_LIMIT" label="Last change" disable-swipe>
    <ToastRoot
      :key="`${notice.change} ${notice.question} ${notice.changesToUndo}`"
      open
      type="background"
      class="on-pine flex items-center gap-1 rounded-xl bg-ink py-1.5 pr-1.5 pl-4 text-detail text-surface shadow-floating motion-safe:animate-appear"
      @update:open="emit('dismiss')"
    >
      <div class="min-w-0 flex-1 py-1">
        <ToastTitle class="font-semibold wrap-anywhere">{{ notice.change }}</ToastTitle>
        <ToastDescription class="truncate text-caption text-pine-ink">{{ notice.question }}</ToastDescription>
        <p v-if="notice.changesToUndo" class="text-caption text-pine-ink">{{ notice.changesToUndo }}</p>
      </div>
      <button
        type="button"
        class="flex min-h-11 items-center gap-1.5 rounded-lg px-3 font-semibold hover:bg-quiet-ink md:min-h-9"
        :aria-keyshortcuts="shortcut.forScreenReaders"
        :title="`Undo (${shortcut.shown})`"
        @click="emit('undo')"
      >
        <Undo2 :size="16" aria-hidden="true" />
        Undo
      </button>
      <ToastClose
        class="grid size-11 place-items-center rounded-lg text-pine-ink hover:bg-quiet-ink md:size-9"
        aria-label="Close this message"
      >
        <X :size="16" aria-hidden="true" />
      </ToastClose>
    </ToastRoot>
    <ToastViewport label="Last change, press {hotkey} to go here" class="outline-none" />
  </ToastProvider>
</template>

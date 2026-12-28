<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot } from 'reka-ui'
import { focusQuestionTitle } from '../composables/useSteadyFocus.ts'

defineProps<{ isOpen: boolean }>()
const emit = defineEmits<{ close: []; closed: [] }>()

const startAtTitle = (event: Event) => {
  event.preventDefault()
  focusQuestionTitle()
}

const leaveFocusToPage = (event: Event) => {
  event.preventDefault()
  emit('closed')
}
</script>

<template>
  <DialogRoot :open="isOpen" @update:open="emit('close')">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 bg-surface" />
      <DialogContent
        :aria-describedby="undefined"
        class="fixed inset-0 z-10 flex flex-col overflow-y-auto overscroll-contain bg-surface outline-none"
        @open-auto-focus="startAtTitle"
        @close-auto-focus="leaveFocusToPage"
      >
        <div class="top-0 z-10 border-b border-line bg-surface tall:sticky">
          <button
            type="button"
            class="flex min-h-12 items-center gap-2 px-4 text-detail font-semibold text-action"
            @click="emit('close')"
          >
            <ArrowLeft :size="18" aria-hidden="true" />
            Back to the list
          </button>
          <slot name="notice" />
        </div>
        <slot />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

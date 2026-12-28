<script setup lang="ts">
import { ArrowLeft } from '@lucide/vue'
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot } from 'reka-ui'
import { useTemplateRef, watch } from 'vue'
import { focusQuestionTitle } from '../composables/useSteadyFocus.ts'

const { questionId } = defineProps<{ questionId: string | null }>()
const emit = defineEmits<{ close: []; closed: [] }>()

const content = useTemplateRef('content')

watch(
  () => questionId,
  () => content.value?.scrollTo({ top: 0 }),
  { flush: 'post' },
)

const showKeyboardFocus = ({ target }: FocusEvent) => {
  if (target instanceof HTMLElement && target.matches(':focus-visible')) target.scrollIntoView({ block: 'nearest' })
}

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
  <DialogRoot :open="questionId !== null" @update:open="emit('close')">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 bg-surface" />
      <DialogContent
        as-child
        :aria-describedby="undefined"
        @open-auto-focus="startAtTitle"
        @close-auto-focus="leaveFocusToPage"
      >
        <div
          ref="content"
          class="fixed inset-0 z-10 flex flex-col overflow-y-auto overscroll-contain bg-surface outline-none"
          @focusin="showKeyboardFocus"
        >
          <div class="border-b border-line bg-surface">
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
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

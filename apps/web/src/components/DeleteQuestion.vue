<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue'
import {
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogRoot,
  AlertDialogTitle,
} from 'reka-ui'
import { computed } from 'vue'
import { DELETE_QUESTION, DELETION_RUNS } from '@open-requests/core/accountView'
import PageButton from './PageButton.vue'

const isOpen = defineModel<boolean>({ required: true })
const { isDeleting } = defineProps<{ isDeleting: boolean }>()
const emit = defineEmits<{ confirm: []; closed: [] }>()

const message = computed(() => (isDeleting ? DELETION_RUNS : DELETE_QUESTION))

const stayWhileDeleting = (event: Event) => {
  if (isDeleting) event.preventDefault()
}

const reportClosed = (event: Event) => {
  event.preventDefault()
  emit('closed')
}
</script>

<template>
  <AlertDialogRoot v-model:open="isOpen">
    <AlertDialogPortal>
      <AlertDialogOverlay class="fixed inset-0 z-20 bg-pine/40" />
      <AlertDialogContent
        class="fixed top-1/2 left-1/2 z-30 w-md max-w-[calc(100vw-2rem)] -translate-1/2 rounded-xl border border-strong-line bg-surface px-6 py-5 shadow-floating outline-none"
        @escape-key-down="stayWhileDeleting"
        @close-auto-focus="reportClosed"
      >
        <div :role="isDeleting ? 'status' : undefined">
          <AlertDialogTitle class="flex items-center gap-2.5 text-heading font-bold">
            <LoaderCircle
              v-if="isDeleting"
              class="shrink-0 text-action motion-safe:animate-spin"
              :size="22"
              aria-hidden="true"
            />
            {{ message.title }}
          </AlertDialogTitle>
          <AlertDialogDescription class="mt-2 text-quiet-ink">{{ message.text }}</AlertDialogDescription>
        </div>
        <div v-if="!isDeleting" class="mt-5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel as-child>
            <PageButton kind="quiet">Keep everything</PageButton>
          </AlertDialogCancel>
          <PageButton kind="danger" @click="emit('confirm')">Delete and sign out</PageButton>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>

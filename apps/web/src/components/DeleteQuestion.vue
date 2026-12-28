<script setup lang="ts">
import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogRoot,
  AlertDialogTitle,
} from 'reka-ui'
import { DELETE_QUESTION } from '@open-requests/core/accountView'
import PageButton from './PageButton.vue'

const isOpen = defineModel<boolean>({ required: true })
const emit = defineEmits<{ confirm: [] }>()
</script>

<template>
  <AlertDialogRoot v-model:open="isOpen">
    <AlertDialogPortal>
      <AlertDialogOverlay class="fixed inset-0 z-20 bg-pine/40" />
      <AlertDialogContent
        class="fixed top-1/2 left-1/2 z-30 w-md max-w-[calc(100vw-2rem)] -translate-1/2 rounded-xl border border-strong-line bg-surface px-6 py-5 shadow-floating"
      >
        <AlertDialogTitle class="text-heading font-bold">{{ DELETE_QUESTION.title }}</AlertDialogTitle>
        <AlertDialogDescription class="mt-2 text-quiet-ink">{{ DELETE_QUESTION.text }}</AlertDialogDescription>
        <div class="mt-5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel as-child>
            <PageButton kind="quiet">Keep everything</PageButton>
          </AlertDialogCancel>
          <AlertDialogAction as-child>
            <PageButton kind="danger" @click="emit('confirm')">Delete and sign out</PageButton>
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>

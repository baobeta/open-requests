<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue'
import { useFocus, useTitle } from '@vueuse/core'
import { computed, useTemplateRef } from 'vue'
import type { Note } from '@open-requests/core/draftView'
import { PAGE_NAME } from '@open-requests/core/pageView'
import PageButton from './PageButton.vue'

const { isLoading } = defineProps<{ message: Note; isLoading?: boolean; help?: string | null }>()
const emit = defineEmits<{ tryAgain: [] }>()

const card = useTemplateRef('card')
const firstHelp = computed(() => (isLoading ? null : card.value?.querySelector<HTMLElement>('a, button')))
useTitle(PAGE_NAME)
useFocus(firstHelp, { initialValue: true })
</script>

<template>
  <main class="grid flex-1 place-items-center p-6">
    <div ref="card" class="grid max-w-md gap-5 rounded-xl border border-line bg-surface px-8 py-7">
      <div :role="isLoading ? 'status' : 'alert'">
        <h1 class="flex items-center gap-2.5 text-heading font-bold">
          <LoaderCircle
            v-if="isLoading"
            class="shrink-0 text-action motion-safe:animate-spin"
            :size="22"
            aria-hidden="true"
          />
          {{ message.title }}
        </h1>
        <p class="mt-2 text-quiet-ink">{{ message.text }}</p>
        <p v-if="help" class="mt-2 text-caption text-quiet-ink">{{ help }}</p>
      </div>
      <slot>
        <PageButton v-if="!isLoading" kind="main" class="w-fit" @click="emit('tryAgain')"> Try again </PageButton>
      </slot>
    </div>
  </main>
</template>

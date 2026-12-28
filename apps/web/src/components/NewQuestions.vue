<script setup lang="ts">
import { MessageCirclePlus, X } from '@lucide/vue'

defineProps<{ text: string | null }>()
const emit = defineEmits<{ show: []; dismiss: [] }>()
</script>

<template>
  <div
    :class="
      text
        ? 'flex max-w-xl items-center gap-1 rounded-lg border border-line bg-surface py-1 pr-1 pl-3.5 text-detail'
        : 'sr-only'
    "
  >
    <MessageCirclePlus v-if="text" class="mr-1.5 shrink-0 text-quiet-ink" :size="16" aria-hidden="true" />
    <p role="status" class="min-w-0 flex-1 font-semibold">{{ text }}</p>
    <template v-if="text">
      <button
        type="button"
        aria-label="Show the new question"
        class="min-h-11 rounded-lg px-3 font-semibold text-action hover:bg-line md:min-h-8"
        @click="emit('show')"
      >
        Show
      </button>
      <button
        type="button"
        aria-label="Hide this note"
        class="grid size-11 shrink-0 place-items-center rounded-lg text-quiet-ink hover:bg-line md:size-8"
        @click="emit('dismiss')"
      >
        <X :size="16" aria-hidden="true" />
      </button>
    </template>
  </div>
</template>

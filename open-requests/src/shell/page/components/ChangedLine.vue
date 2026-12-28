<script setup lang="ts">
import { Check } from '@lucide/vue'
import PageButton from './PageButton.vue'

defineProps<{ text: string }>()
const emit = defineEmits<{ undo: [] }>()
</script>

<template>
  <div class="flex items-center gap-3 rounded-md border border-line py-2 pr-2.5 pl-4 motion-safe:animate-appear">
    <Check class="shrink-0 text-action" :size="18" aria-hidden="true" />
    <p role="status" class="min-w-0 flex-1 font-semibold wrap-anywhere">{{ text }}</p>
    <PageButton kind="outline" @click="emit('undo')">Undo</PageButton>
  </div>
</template>

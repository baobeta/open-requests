<script setup lang="ts">
import { Info, TriangleAlert } from '@lucide/vue'
import type { Note } from '@open-requests/core/draftView'

defineProps<{ note: Note; isWarning?: boolean }>()
</script>

<template>
  <div
    class="flex gap-2.5 rounded-lg border px-3.5 py-3 text-detail"
    :class="isWarning ? 'border-decide-line bg-decide-ground' : 'border-line bg-surface'"
  >
    <component
      :is="isWarning ? TriangleAlert : Info"
      class="mt-0.5 shrink-0"
      :class="isWarning ? 'text-decide-ink' : 'text-quiet-ink'"
      :size="16"
      aria-hidden="true"
    />
    <div class="min-w-0 wrap-anywhere">
      <p class="font-semibold">{{ note.title }}</p>
      <p :class="isWarning ? 'text-ink' : 'text-quiet-ink'">{{ note.text }}</p>
      <slot />
    </div>
  </div>
</template>

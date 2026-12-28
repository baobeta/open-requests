<script setup lang="ts">
import type { Note } from '@open-requests/core/draftView'

const { look = 'full' } = defineProps<{ notes: Note[]; look?: 'full' | 'titles' | 'in-a-row' }>()

const LAYOUTS = {
  full: 'grid gap-y-2.5',
  titles: 'flex flex-wrap',
  'in-a-row': 'flex flex-wrap gap-y-1',
}
</script>

<template>
  <div class="gap-x-4 text-caption text-pine-quiet-ink wrap-anywhere" :class="LAYOUTS[look]">
    <p v-for="{ title, text } in notes" :key="title">
      <strong class="font-semibold text-pine-ink">{{ title }}</strong>
      <template v-if="look !== 'titles'"
        ><br v-if="look === 'full'" />
        {{ text }}</template
      >
    </p>
  </div>
</template>

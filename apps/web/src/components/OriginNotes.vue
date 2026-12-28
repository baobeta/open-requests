<script setup lang="ts">
import type { Note } from '@open-requests/core/draftView'

const { look = 'full' } = defineProps<{ notes: Note[]; look?: 'full' | 'titles' | 'one-line' }>()

const LAYOUTS = {
  full: 'grid gap-y-2.5',
  titles: 'flex flex-wrap',
  'one-line': 'grid grid-cols-[auto_minmax(0,1fr)]',
}
</script>

<template>
  <div class="gap-x-5 text-caption text-pine-quiet-ink wrap-anywhere" :class="LAYOUTS[look]">
    <p
      v-for="{ title, text } in notes"
      :key="title"
      :class="{ truncate: look === 'one-line' }"
      :title="look === 'one-line' ? `${title}. ${text}` : undefined"
    >
      <strong class="font-semibold text-pine-ink">{{ title }}</strong>
      <template v-if="look !== 'titles'"
        ><br v-if="look === 'full'" />
        {{ text }}</template
      >
    </p>
  </div>
</template>

<script setup lang="ts">
import type { Note } from '@open-requests/core/draftView'

defineProps<{ notes: Note[]; isShort?: boolean }>()
</script>

<template>
  <div
    class="gap-x-4 text-caption text-pine-quiet-ink wrap-anywhere"
    :class="isShort ? 'flex flex-wrap gap-y-0' : 'grid gap-y-2.5'"
  >
    <p v-for="{ title, text } in notes" :key="title">
      <strong class="font-semibold text-pine-ink">{{ title }}</strong>
      <template v-if="!isShort"><br />{{ text }}</template>
    </p>
  </div>
</template>

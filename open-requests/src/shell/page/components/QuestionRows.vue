<script setup lang="ts">
import type { RowView } from '@open-requests/core/pageView'
import ChangedLine from './ChangedLine.vue'
import QuestionRow from './QuestionRow.vue'

defineProps<{ rows: RowView[] }>()
const emit = defineEmits<{ select: [rowId: string]; undo: [] }>()
</script>

<template>
  <ul class="grid gap-2">
    <li v-for="row in rows" :key="`${row.kind} ${row.id}`" class="min-w-0">
      <ChangedLine v-if="row.kind === 'changed'" :text="row.text" @undo="emit('undo')" />
      <button
        v-else
        type="button"
        v-bind="{ 'data-row-id': row.id }"
        :aria-label="row.label"
        :aria-current="row.isSelected ? 'true' : undefined"
        class="block w-full rounded-md px-4 pt-3 pb-2.5 text-left ring-inset transition-colors"
        :class="row.isSelected ? 'bg-selected ring-2 ring-action' : 'bg-surface hover:bg-selected/50'"
        @click="emit('select', row.id)"
      >
        <QuestionRow :row="row" />
      </button>
    </li>
  </ul>
</template>

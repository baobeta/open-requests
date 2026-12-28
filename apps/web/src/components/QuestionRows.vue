<script setup lang="ts">
import { ListboxContent, ListboxItem, ListboxRoot } from 'reka-ui'
import { computed, useTemplateRef } from 'vue'
import type { RowView } from '@open-requests/core/pageView'
import { LIST_TITLE_ID } from '../composables/useSteadyFocus.ts'
import QuestionRow from './QuestionRow.vue'

const { rows, isWide } = defineProps<{ rows: RowView[]; isWide: boolean }>()
const emit = defineEmits<{ select: [rowId: string] }>()

const listbox = useTemplateRef('listbox')
const selectedId = computed(() => rows.find(({ isSelected }) => isSelected)?.id ?? null)

const select = (rowId: unknown) => {
  if (typeof rowId === 'string') emit('select', rowId)
}

const openWhileMoving = (highlighted: { value: unknown } | undefined) => {
  if (isWide) select(highlighted?.value)
}

const keepRowForKeys = (rowId: string) => listbox.value?.highlightItem(rowId, { focus: false })
const returnToSelectedRow = () => listbox.value?.highlightSelected(undefined, false)
</script>

<template>
  <ListboxRoot
    ref="listbox"
    :model-value="selectedId"
    selection-behavior="replace"
    keep-focus-on-value-change
    @update:model-value="select"
    @highlight="openWhileMoving"
    @leave="returnToSelectedRow"
  >
    <ListboxContent :aria-labelledby="LIST_TITLE_ID">
      <ListboxItem v-for="row in rows" :key="row.id" :value="row.id" as-child>
        <div
          v-bind="{ 'data-row-id': row.id }"
          :aria-label="row.label"
          class="cursor-pointer border-b border-l-4 border-b-line border-l-transparent py-3 pr-4 pl-3 md:pr-5 md:pl-4 -outline-offset-2 hover:bg-surface/60 aria-selected:border-l-action aria-selected:bg-surface"
          @focus="keepRowForKeys(row.id)"
        >
          <QuestionRow :row="row" />
        </div>
      </ListboxItem>
    </ListboxContent>
  </ListboxRoot>
</template>

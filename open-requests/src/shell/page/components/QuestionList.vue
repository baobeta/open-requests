<script setup lang="ts">
import type { Place, StepFilter } from '@open-requests/core/pageState'
import type { PageView } from '@open-requests/core/pageView'
import EmptyMessage from './EmptyMessage.vue'
import NoteBox from './NoteBox.vue'
import QuestionRows from './QuestionRows.vue'
import StepFilterGroup from './StepFilterGroup.vue'

defineProps<{ view: PageView }>()
const emit = defineEmits<{
  chooseStep: [step: StepFilter]
  select: [rowId: string]
  goTo: [place: Partial<Place>]
  undo: []
}>()
</script>

<template>
  <section aria-label="Questions" class="grid min-w-0 content-start gap-3.5">
    <StepFilterGroup v-if="view.steps.length > 0" :steps="view.steps" @choose="(step) => emit('chooseStep', step)" />
    <NoteBox v-for="note in view.notes" :key="note.title" :note="note" />
    <EmptyMessage v-if="view.empty" :empty="view.empty" @go-to="(place) => emit('goTo', place)" />
    <QuestionRows v-else :rows="view.rows" @select="(rowId) => emit('select', rowId)" @undo="emit('undo')" />
  </section>
</template>

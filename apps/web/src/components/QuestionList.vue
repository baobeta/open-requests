<script setup lang="ts">
import { computed } from 'vue'
import type { AccountView } from '@open-requests/core/accountView'
import type { Place, StepFilter } from '@open-requests/core/pageState'
import type { PageView } from '@open-requests/core/pageView'
import { focusSearchField, LIST_TITLE_ID } from '../composables/useSteadyFocus.ts'
import EmptyMessage from './EmptyMessage.vue'
import ListAge from './ListAge.vue'
import NewQuestions from './NewQuestions.vue'
import NoteBox from './NoteBox.vue'
import QuestionRows from './QuestionRows.vue'
import SaveProblems from './SaveProblems.vue'
import SearchField from './SearchField.vue'
import StepFilterGroup from './StepFilterGroup.vue'

const { view } = defineProps<{ view: PageView; isWide: boolean; account: AccountView | null }>()
const emit = defineEmits<{
  chooseStep: [step: StepFilter]
  search: [words: string]
  select: [rowId: string]
  goTo: [place: Partial<Place>]
  fetchEmails: []
  tryAgain: []
  showNewQuestion: []
  dismissNewQuestions: []
}>()

const viewName = computed(() => view.views.find(({ isSelected }) => isSelected)?.view ?? 'open')

const goTo = (place: Partial<Place>) => {
  if (place.search === '') focusSearchField()
  emit('goTo', place)
}
</script>

<template>
  <section :aria-labelledby="LIST_TITLE_ID" class="flex min-w-0 flex-1 flex-col md:min-h-0">
    <div class="grid gap-3.5 border-b border-line px-4 pt-5.5 pb-4 md:px-5">
      <div>
        <h1
          :id="LIST_TITLE_ID"
          tabindex="-1"
          class="w-fit rounded-xs text-heading font-bold tracking-tight text-balance tabular-nums wrap-anywhere"
        >
          {{ view.title }}
        </h1>
        <p v-if="view.detail" class="mt-1 text-detail text-quiet-ink">{{ view.detail }}</p>
        <ListAge v-if="account" :account="account" @fetch-emails="emit('fetchEmails')" />
      </div>
      <SearchField
        v-if="view.search"
        :search="view.search"
        :has-rows="view.empty === null"
        @search="(words) => emit('search', words)"
      />
      <StepFilterGroup v-if="view.steps.length > 0" :steps="view.steps" @choose="(step) => emit('chooseStep', step)" />
      <slot />
      <SaveProblems :problems="view.problems" @try-again="emit('tryAgain')" />
      <NoteBox v-for="note in view.notes" :key="note.title" :note="note" class="max-w-xl" />
      <NewQuestions :text="view.newQuestions" @show="emit('showNewQuestion')" @dismiss="emit('dismissNewQuestions')" />
    </div>
    <EmptyMessage
      v-if="view.empty"
      :empty="view.empty"
      :view-name="viewName"
      :account="account"
      @go-to="goTo"
      @fetch-emails="emit('fetchEmails')"
    />
    <QuestionRows
      v-else
      :rows="view.rows"
      :open-id="view.question?.id ?? null"
      :is-wide="isWide"
      class="flex-1 md:min-h-0 md:overflow-y-auto"
      @select="(rowId) => emit('select', rowId)"
    />
  </section>
</template>

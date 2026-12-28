<script setup lang="ts">
import { DialogTitle } from 'reka-ui'
import type { PageDrafts } from '../../../core/pageDrafts.ts'
import type { PageList } from '../../../core/pageList.ts'
import { useQuestionList } from '../composables/useQuestionList.ts'
import OriginNotes from './OriginNotes.vue'
import PageBar from './PageBar.vue'
import PageRail from './PageRail.vue'
import QuestionDetail from './QuestionDetail.vue'
import QuestionDialog from './QuestionDialog.vue'
import QuestionList from './QuestionList.vue'
import UndoToast from './UndoToast.vue'

const { list, drafts } = defineProps<{ list: PageList; drafts: PageDrafts }>()

const {
  view, isWide, hasRail, copy, returnToList, chooseView, chooseProject, chooseStep, goTo, select, close, act,
  stopNaming, savePerson, undo, dismissNotice,
} = useQuestionList(list, drafts)
</script>

<template>
  <div class="flex min-h-dvh flex-col md:h-dvh wide:grid wide:grid-cols-[15.25rem_minmax(0,1fr)]">
    <PageRail v-if="hasRail" :view="view" @choose-view="chooseView" @choose-project="chooseProject" />
    <PageBar v-else :view="view" :is-wide="isWide" @choose-view="chooseView" @choose-project="chooseProject" />
    <main
      class="flex flex-1 flex-col md:min-h-0"
      :class="{ 'md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] wide:grid-cols-[26.5rem_minmax(0,1fr)]': view.question && isWide }"
    >
      <div class="flex min-w-0 flex-1 flex-col bg-ground md:min-h-0" :class="{ 'md:border-r md:border-line': view.question }">
        <QuestionList :view="view" :is-wide="isWide" @choose-step="chooseStep" @select="select" @go-to="goTo" />
        <div v-if="view.notice && (isWide || !view.question)" class="sticky bottom-0 p-3 md:max-w-106">
          <UndoToast :notice="view.notice" @undo="undo" @dismiss="dismissNotice" />
        </div>
      </div>
      <QuestionDetail
        v-if="isWide && view.question"
        :key="view.question.id"
        :question="view.question"
        @act="act"
        @stop-naming="stopNaming"
        @save-person="savePerson"
        @copy="(message) => view.question && copy(view.question.id, message)"
      />
    </main>
    <footer v-if="!hasRail" class="on-pine bg-pine px-4 py-2.5 md:px-5">
      <OriginNotes :notes="view.origin" class="md:grid-cols-2" />
    </footer>
    <QuestionDialog v-if="!isWide" :is-open="view.question !== null" @close="close" @closed="returnToList">
      <template #notice>
        <div v-if="view.notice" class="px-3 pb-3">
          <UndoToast :notice="view.notice" @undo="undo" @dismiss="dismissNotice" />
        </div>
      </template>
      <QuestionDetail
        v-if="view.question"
        :key="view.question.id"
        :question="view.question"
        :title-tag="DialogTitle"
        @act="act"
        @stop-naming="stopNaming"
        @save-person="savePerson"
        @copy="(message) => view.question && copy(view.question.id, message)"
      />
    </QuestionDialog>
  </div>
</template>

<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import { DialogTitle } from 'reka-ui'
import { toRef, type Component } from 'vue'
import type { AccountView } from '@open-requests/core/accountView'
import type { PageData } from '../composables/usePageData.ts'
import type { ShownPerson } from '../composables/useServer.ts'
import { useQuestionList } from '../composables/useQuestionList.ts'
import { useShortcuts } from '../composables/useShortcuts.ts'
import ConflictToast from './ConflictToast.vue'
import PageFrame from './PageFrame.vue'
import QuestionDetail from './QuestionDetail.vue'
import QuestionDialog from './QuestionDialog.vue'
import QuestionList from './QuestionList.vue'
import SaveProblems from './SaveProblems.vue'
import UndoToast from './UndoToast.vue'

const props = defineProps<{ personId: ShownPerson; data: PageData; account: AccountView | null }>()
const emit = defineEmits<{ fetchEmails: [] }>()

const {
  view,
  isWide,
  copy,
  returnToList,
  chooseView,
  chooseProject,
  chooseStep,
  search,
  goTo,
  select,
  showQuestion,
  close,
  act,
  stopNaming,
  savePerson,
  undo,
  keepTheirs,
  chooseMine,
  dismissNotice,
  showNewQuestion,
  dismissNewQuestions,
  tryAgain,
} = useQuestionList(props.personId, toRef(props, 'data'))

useShortcuts({
  'main-action': () => {
    const { actions, naming } = view.value.question ?? {}
    if (actions && !naming) act(actions.main.action)
  },
  undo: () => {
    if (view.value.notice) undo()
  },
})

const [DefineLastChange, LastChange] = createReusableTemplate()
const [DefineDetail, OpenDetail] = createReusableTemplate<{ titleTag?: Component }>()
</script>

<template>
  <DefineLastChange>
    <ConflictToast v-if="view.conflict" :conflict="view.conflict" @keep-theirs="keepTheirs" @choose-mine="chooseMine" />
    <UndoToast v-if="view.notice" :notice="view.notice" @undo="undo" @dismiss="dismissNotice" />
  </DefineLastChange>
  <DefineDetail v-slot="{ titleTag }">
    <QuestionDetail
      v-if="view.question"
      :key="view.question.id"
      :question="view.question"
      :title-tag="titleTag"
      @act="act"
      @stop-naming="stopNaming"
      @save-person="savePerson"
      @copy="(message, text) => view.question && copy(view.question.id, message, text)"
      @show-question="showQuestion"
    />
  </DefineDetail>
  <PageFrame :view="view" @choose-view="chooseView" @choose-project="chooseProject">
    <template #account><slot name="account" /></template>
    <main
      class="flex flex-1 flex-col md:min-h-0"
      :class="{
        'md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] wide:grid-cols-[26.5rem_minmax(0,1fr)]':
          view.question && isWide,
      }"
    >
      <div
        class="flex min-w-0 flex-1 flex-col bg-ground md:min-h-0"
        :class="{ 'md:border-r md:border-line': view.question }"
      >
        <QuestionList
          :view="view"
          :is-wide="isWide"
          :account="account"
          @choose-step="chooseStep"
          @search="search"
          @select="select"
          @go-to="goTo"
          @fetch-emails="emit('fetchEmails')"
          @try-again="tryAgain"
          @show-new-question="showNewQuestion"
          @dismiss-new-questions="dismissNewQuestions"
        >
          <slot name="account-notes" />
        </QuestionList>
        <div
          v-if="(view.notice || view.conflict) && (isWide || !view.question)"
          class="sticky bottom-0 grid grid-cols-[minmax(0,1fr)] gap-2 p-3 md:max-w-106"
        >
          <LastChange />
        </div>
      </div>
      <OpenDetail v-if="isWide" />
    </main>
    <QuestionDialog v-if="!isWide" :question-id="view.question?.id ?? null" @close="close" @closed="returnToList">
      <template #notice>
        <div class="grid grid-cols-[minmax(0,1fr)] gap-2 px-3 pb-3 empty:hidden">
          <SaveProblems :problems="view.problems" @try-again="tryAgain" />
          <LastChange v-if="view.notice || view.conflict" />
        </div>
      </template>
      <OpenDetail :title-tag="DialogTitle" />
    </QuestionDialog>
  </PageFrame>
</template>

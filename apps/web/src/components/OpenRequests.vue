<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import { DialogTitle } from 'reka-ui'
import { toRef, type Component } from 'vue'
import type { PageData } from '../composables/usePageData.ts'
import type { ShownPerson } from '../composables/useServer.ts'
import { useQuestionList } from '../composables/useQuestionList.ts'
import ConflictToast from './ConflictToast.vue'
import OriginNotes from './OriginNotes.vue'
import PageBar from './PageBar.vue'
import PageRail from './PageRail.vue'
import QuestionDetail from './QuestionDetail.vue'
import QuestionDialog from './QuestionDialog.vue'
import QuestionList from './QuestionList.vue'
import UndoToast from './UndoToast.vue'

const props = defineProps<{ personId: ShownPerson; data: PageData }>()
const emit = defineEmits<{ fetchEmails: [] }>()

const {
  view,
  isWide,
  hasRail,
  copy,
  returnToList,
  chooseView,
  chooseProject,
  chooseStep,
  goTo,
  select,
  close,
  act,
  stopNaming,
  savePerson,
  undo,
  keepTheirs,
  chooseMine,
  dismissNotice,
} = useQuestionList(props.personId, toRef(props, 'data'))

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
      @copy="(message) => view.question && copy(view.question.id, message)"
    />
  </DefineDetail>
  <div class="flex min-h-dvh flex-col md:h-dvh wide:grid wide:grid-cols-[15.25rem_minmax(0,1fr)]">
    <PageRail v-if="hasRail" :view="view" @choose-view="chooseView" @choose-project="chooseProject">
      <slot name="account" />
    </PageRail>
    <PageBar v-else :view="view" :is-wide="isWide" @choose-view="chooseView" @choose-project="chooseProject">
      <slot name="account" />
    </PageBar>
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
          @choose-step="chooseStep"
          @select="select"
          @go-to="goTo"
          @fetch-emails="emit('fetchEmails')"
        >
          <slot name="account-notes" />
        </QuestionList>
        <div
          v-if="(view.notice || view.conflict) && (isWide || !view.question)"
          class="sticky bottom-0 grid gap-2 p-3 md:max-w-106"
        >
          <LastChange />
        </div>
      </div>
      <OpenDetail v-if="isWide" />
    </main>
    <footer v-if="!hasRail" class="on-pine bg-pine px-4 py-2.5 md:px-5">
      <OriginNotes :notes="view.origin" class="md:grid-cols-2" />
    </footer>
    <QuestionDialog v-if="!isWide" :question-id="view.question?.id ?? null" @close="close" @closed="returnToList">
      <template #notice>
        <div v-if="view.notice || view.conflict" class="grid gap-2 px-3 pb-3"><LastChange /></div>
      </template>
      <OpenDetail :title-tag="DialogTitle" />
    </QuestionDialog>
  </div>
</template>

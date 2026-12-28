<script setup lang="ts">
import { createReusableTemplate } from '@vueuse/core'
import { DialogTitle } from 'reka-ui'
import type { Component } from 'vue'
import type { PageDrafts } from '@open-requests/core/pageDrafts'
import type { PageList } from '@open-requests/core/pageList'
import { useQuestionList } from '../composables/useQuestionList.ts'
import ChangedLine from './ChangedLine.vue'
import PageHeader from './PageHeader.vue'
import QuestionDetail from './QuestionDetail.vue'
import QuestionDialog from './QuestionDialog.vue'
import QuestionList from './QuestionList.vue'

const { list, drafts } = defineProps<{ list: PageList; drafts: PageDrafts }>()

const { view, isWide, copy, returnToList, chooseView, chooseProject, chooseStep, goTo, select, close, act, undo } =
  useQuestionList(list, drafts)

const [DefineDetail, OpenDetail] = createReusableTemplate<{ titleTag?: Component }>()
</script>

<template>
  <DefineDetail v-slot="{ titleTag }">
    <QuestionDetail
      v-if="view.question"
      :key="view.question.id"
      :question="view.question"
      :title-tag="titleTag"
      @act="act"
      @copy="(card) => view.question && copy(view.question.id, card)"
    />
  </DefineDetail>
  <div class="mx-auto flex min-h-dvh max-w-384 flex-col px-4 pt-6 pb-5 md:px-8 md:pt-8 lg:px-12">
    <PageHeader :view="view" @choose-view="chooseView" @choose-project="chooseProject" />
    <main
      class="mt-6 flex-1"
      :class="{ 'md:grid md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:items-start md:gap-8 lg:gap-11': view.question && isWide }"
    >
      <QuestionList
        :view="view"
        :class="{ 'max-w-4xl': !view.question }"
        @choose-step="chooseStep"
        @select="select"
        @go-to="goTo"
        @undo="undo"
      />
      <div
        v-if="isWide && view.question"
        class="-m-1 p-1 md:sticky md:top-5 md:max-h-[calc(100dvh-2.5rem)] md:overflow-y-auto md:overscroll-contain"
      >
        <OpenDetail />
      </div>
    </main>
    <footer class="mt-10 grid gap-0.5 text-caption text-quiet-ink">
      <p v-for="sentence in view.footer" :key="sentence">{{ sentence }}</p>
    </footer>
    <QuestionDialog v-if="!isWide" :question-id="view.question?.id ?? null" @close="close" @closed="returnToList">
      <template #notice>
        <ChangedLine v-if="view.notice" :text="view.notice.text" class="mx-4 mb-3" @undo="undo" />
      </template>
      <div class="px-4 pt-5 pb-8"><OpenDetail :title-tag="DialogTitle" /></div>
    </QuestionDialog>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import type { DraftMessageView } from '@open-requests/core/draftView'
import type { QuestionAction } from '@open-requests/core/pageState'
import type { QuestionView } from '@open-requests/core/pageView'
import { QUESTION_TITLE_ID } from '../composables/useSteadyFocus.ts'
import EmailConversation from './EmailConversation.vue'
import NextStepCard from './NextStepCard.vue'
import NoteBox from './NoteBox.vue'
import OtherQuestions from './OtherQuestions.vue'
import QuestionActions from './QuestionActions.vue'

const { titleTag = 'h2' } = defineProps<{ question: QuestionView; titleTag?: Component | string }>()
const emit = defineEmits<{
  act: [action: QuestionAction]
  stopNaming: []
  savePerson: [name: string]
  copy: [message: DraftMessageView]
  showQuestion: [questionId: string]
}>()
</script>

<template>
  <article :aria-labelledby="QUESTION_TITLE_ID" class="flex min-w-0 flex-1 flex-col bg-surface md:min-h-0 tall:min-h-0">
    <div
      class="flex-1 px-4 pt-4 pb-8 md:min-h-0 md:overflow-y-auto tall:min-h-0 tall:overflow-y-auto tall:overscroll-contain md:px-6 md:pt-6 wide:px-9"
    >
      <div class="grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6">
        <header class="wrap-anywhere">
          <p v-if="question.asker" class="text-detail text-quiet-ink text-pretty">
            <strong class="font-semibold text-ink">{{ question.asker.name }}</strong>, {{ question.asker.details }}
          </p>
          <component
            :is="titleTag"
            :id="QUESTION_TITLE_ID"
            tabindex="-1"
            class="mt-1 w-fit rounded-xs text-heading font-bold tracking-tight text-balance md:text-question"
          >
            {{ question.title }}
          </component>
          <p v-if="question.status" class="mt-2 inline-block rounded-md bg-line px-2 py-0.5 text-caption font-semibold">
            {{ question.status }}
          </p>
          <p role="status" class="text-detail font-semibold" :class="{ 'mt-2': question.changeOfOthers }">
            {{ question.changeOfOthers }}
          </p>
        </header>
        <NoteBox v-if="question.warning" :note="question.warning" is-warning />
        <NextStepCard
          v-if="question.nextStep"
          :next-step="question.nextStep"
          @copy="(message) => emit('copy', message)"
        />
        <NoteBox v-if="question.missingDraft" :note="question.missingDraft" />
        <OtherQuestions
          v-if="question.conversation.otherQuestions"
          :others="question.conversation.otherQuestions"
          @show="(questionId) => emit('showQuestion', questionId)"
        />
        <EmailConversation :conversation="question.conversation" />
      </div>
    </div>
    <QuestionActions
      v-if="question.actions"
      :actions="question.actions"
      :naming="question.naming"
      @act="(action) => emit('act', action)"
      @stop-naming="emit('stopNaming')"
      @save-person="(name) => emit('savePerson', name)"
    />
  </article>
</template>

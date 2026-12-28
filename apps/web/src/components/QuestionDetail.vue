<script setup lang="ts">
import type { Component } from 'vue'
import type { MessageCard as MessageCardView } from '@open-requests/core/draftView'
import type { QuestionAction } from '@open-requests/core/pageState'
import type { QuestionView } from '@open-requests/core/pageView'
import { QUESTION_TITLE_ID } from '../composables/useSteadyFocus.ts'
import FactSources from './FactSources.vue'
import MarkedText from './MarkedText.vue'
import MessageCard from './MessageCard.vue'
import NoteBox from './NoteBox.vue'
import QuestionActions from './QuestionActions.vue'
import WholeConversation from './WholeConversation.vue'

const { titleTag = 'h2' } = defineProps<{ question: QuestionView; titleTag?: Component | string }>()
const emit = defineEmits<{ act: [action: QuestionAction]; copy: [card: MessageCardView] }>()
</script>

<template>
  <article :aria-labelledby="QUESTION_TITLE_ID" class="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 wrap-anywhere">
    <header>
      <p v-if="question.wait" class="inline-block rounded-md bg-badge px-3 py-1 text-detail font-semibold">
        {{ question.wait }}
      </p>
      <component
        :is="titleTag"
        :id="QUESTION_TITLE_ID"
        tabindex="-1"
        class="mt-2.5 text-question font-bold tracking-tight text-balance outline-none"
      >
        {{ question.title }}
      </component>
      <p v-if="question.details" class="text-quiet-ink">{{ question.details }}</p>
    </header>
    <NoteBox v-if="question.warning" :note="question.warning" is-warning />
    <p v-if="question.email" class="text-lead leading-relaxed whitespace-pre-wrap">
      <MarkedText :text="question.email.body" />
    </p>
    <WholeConversation :key="question.id" :conversation="question.conversation" />
    <template v-if="question.prepared">
      <p v-if="question.prepared.intro">{{ question.prepared.intro }}</p>
      <MessageCard
        v-for="card in question.prepared.cards"
        :key="`${card.kind} ${card.messageId}`"
        :card="card"
        @copy="emit('copy', card)"
      />
      <FactSources v-if="question.prepared.sources" :sources="question.prepared.sources" />
    </template>
    <QuestionActions v-if="question.actions" :actions="question.actions" @act="(action) => emit('act', action)" />
  </article>
</template>

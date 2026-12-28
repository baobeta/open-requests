<script setup lang="ts">
import type { OtherQuestionsView } from '@open-requests/core/pageView'

defineProps<{ others: OtherQuestionsView }>()
const emit = defineEmits<{ show: [questionId: string] }>()
</script>

<template>
  <section class="rounded-xl border border-line bg-ground px-4 pt-3 pb-2">
    <h3 class="font-bold">{{ others.title }}</h3>
    <ul class="mt-1 grid">
      <li v-for="question in others.questions" :key="question.id">
        <button
          type="button"
          class="flex min-h-11 w-full items-center rounded-md text-left text-detail font-medium text-action underline decoration-action/40 underline-offset-4 wrap-anywhere hover:decoration-action md:min-h-9"
          @click="emit('show', question.id)"
        >
          {{ question.text }}
        </button>
      </li>
    </ul>
  </section>
</template>

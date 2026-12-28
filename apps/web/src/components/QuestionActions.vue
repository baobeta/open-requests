<script setup lang="ts">
import type { QuestionAction } from '@open-requests/core/pageState'
import type { ActionsView } from '@open-requests/core/pageView'
import PageButton from './PageButton.vue'

defineProps<{ actions: ActionsView }>()
const emit = defineEmits<{ act: [action: QuestionAction] }>()
</script>

<template>
  <div role="group" aria-label="Mark this question" class="mt-1 border-t border-line pt-4">
    <p class="font-semibold">{{ actions.hint }}</p>
    <div class="mt-3 flex flex-wrap items-center gap-x-7 gap-y-1">
      <PageButton :kind="actions.main.isStrong ? 'main' : 'outline'" @click="emit('act', actions.main.action)">
        {{ actions.main.label }}
      </PageButton>
      <button
        v-for="{ label, action } in actions.others"
        :key="label"
        type="button"
        class="min-h-11 font-semibold underline decoration-2 underline-offset-4 hover:text-action"
        @click="emit('act', action)"
      >
        {{ label }}
      </button>
    </div>
  </div>
</template>

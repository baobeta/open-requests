<script setup lang="ts">
import { computed } from 'vue'
import type { QuestionAction } from '@open-requests/core/pageState'
import type { ActionsView, QuestionView } from '@open-requests/core/pageView'
import { nameShortcutHere } from '../composables/useShortcuts.ts'
import PageButton from './PageButton.vue'
import WaitingPopover from './WaitingPopover.vue'

const { actions } = defineProps<{ actions: ActionsView; naming: QuestionView['naming'] }>()
const emit = defineEmits<{ act: [action: QuestionAction]; stopNaming: []; savePerson: [name: string] }>()

const shortcut = nameShortcutHere('main-action')

const FITS_ON_ONE_LINE = 2
const isOnOneLine = computed(() => actions.others.length <= FITS_ON_ONE_LINE)
</script>

<template>
  <div
    role="group"
    aria-label="Clear this question"
    class="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-4 py-3 md:justify-between md:px-6 wide:px-9"
  >
    <div
      v-if="actions.others.length > 0"
      class="flex w-full gap-2 max-md:*:flex-1 md:*:flex-auto wide:justify-end wide:*:flex-initial"
      :class="{ 'lg:w-auto': isOnOneLine }"
    >
      <template v-for="{ label, action } in actions.others" :key="action.kind === 'name-person' ? action.kind : label">
        <WaitingPopover
          v-if="action.kind === 'name-person'"
          :label="label"
          :naming="naming"
          @open="emit('act', action)"
          @close="emit('stopNaming')"
          @save="(name) => emit('savePerson', name)"
        />
        <PageButton v-else kind="quiet" class="max-md:px-1.5" @click="emit('act', action)">{{ label }}</PageButton>
      </template>
    </div>
    <p
      class="text-detail text-quiet-ink max-wide:sr-only"
      :class="{ 'wide:order-first wide:min-w-0 wide:flex-1 wide:basis-24': isOnOneLine }"
    >
      {{ actions.hint }}
    </p>
    <div class="flex items-center gap-3 max-md:w-full md:ml-auto">
      <kbd class="font-sans text-caption text-quiet-ink max-wide:hidden" aria-hidden="true">{{ shortcut.shown }}</kbd>
      <PageButton
        :key="actions.main.label"
        kind="main"
        class="max-md:w-full"
        :aria-keyshortcuts="shortcut.forScreenReaders"
        :title="`${actions.main.label} (${shortcut.shown})`"
        @click="emit('act', actions.main.action)"
      >
        {{ actions.main.label }}
      </PageButton>
    </div>
  </div>
</template>

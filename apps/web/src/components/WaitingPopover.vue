<script setup lang="ts">
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import type { QuestionView } from '@open-requests/core/pageView'
import PageButton from './PageButton.vue'
import PersonForm from './PersonForm.vue'

defineProps<{ label: string; naming: QuestionView['naming'] }>()
const emit = defineEmits<{ open: []; close: []; save: [name: string] }>()

const SPACE_TO_SCREEN_EDGE = 16
</script>

<template>
  <PopoverRoot :open="naming !== null" @update:open="(isOpen) => (isOpen ? emit('open') : emit('close'))">
    <PopoverTrigger as-child>
      <PageButton kind="quiet" class="max-md:px-1.5">{{ label }}</PageButton>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent
        side="top"
        align="end"
        :side-offset="8"
        :collision-padding="SPACE_TO_SCREEN_EDGE"
        class="z-20 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-strong-line bg-surface p-4 shadow-floating motion-safe:animate-appear"
      >
        <PersonForm v-if="naming" :naming="naming" @save="(name) => emit('save', name)" @cancel="emit('close')" />
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

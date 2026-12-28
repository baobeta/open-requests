<script setup lang="ts">
import { Label } from 'reka-ui'
import { ref, useId } from 'vue'
import { LONGEST_PERSON_NAME } from '../../../core/marks.ts'
import type { QuestionView } from '../../../core/pageView.ts'
import PageButton from './PageButton.vue'

const { naming } = defineProps<{ naming: NonNullable<QuestionView['naming']> }>()
const emit = defineEmits<{ save: [name: string]; cancel: [] }>()

const inputId = useId()
const name = ref(naming.name)
</script>

<template>
  <form class="grid gap-3" @submit.prevent="emit('save', name)">
    <Label :for="inputId" class="font-semibold">{{ naming.label }}</Label>
    <input
      :id="inputId"
      v-model="name"
      required
      autocomplete="off"
      :maxlength="LONGEST_PERSON_NAME"
      class="min-h-11 w-full min-w-0 rounded-lg border border-quiet-ink bg-surface px-3 text-field md:min-h-10"
    />
    <div class="flex justify-end gap-2">
      <PageButton kind="quiet" @click="emit('cancel')">Cancel</PageButton>
      <PageButton kind="main" type="submit">Save</PageButton>
    </div>
  </form>
</template>

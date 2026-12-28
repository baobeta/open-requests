<script setup lang="ts">
import { useFocus } from '@vueuse/core'
import { Label } from 'reka-ui'
import { ref, useId, useTemplateRef, watch } from 'vue'
import { LONGEST_PERSON_NAME } from '@open-requests/core/marks'
import type { QuestionView } from '@open-requests/core/pageView'
import PageButton from './PageButton.vue'

const { naming } = defineProps<{ naming: NonNullable<QuestionView['naming']> }>()
const emit = defineEmits<{ save: [name: string]; cancel: [] }>()

const inputId = useId()
const problemId = useId()
const suggestionsId = useId()
const name = ref(naming.name)
const { focused: isInField } = useFocus(useTemplateRef('field'))

watch(
  () => naming,
  ({ problem }) => {
    if (problem) isInField.value = true
  },
  { flush: 'post' },
)
</script>

<template>
  <form class="grid gap-3" novalidate @submit.prevent="emit('save', name)">
    <Label :for="inputId" class="font-semibold">{{ naming.label }}</Label>
    <input
      :id="inputId"
      ref="field"
      v-model="name"
      required
      autocomplete="off"
      :list="suggestionsId"
      :maxlength="LONGEST_PERSON_NAME"
      :aria-invalid="naming.problem !== null"
      :aria-describedby="naming.problem ? problemId : undefined"
      class="min-h-11 w-full min-w-0 rounded-lg border border-quiet-ink bg-surface px-3 text-field md:min-h-10"
    />
    <datalist :id="suggestionsId">
      <option v-for="person in naming.suggestions" :key="person" :value="person" />
    </datalist>
    <p v-if="naming.problem" :id="problemId" role="alert" class="text-detail font-semibold text-long-wait">
      {{ naming.problem }}
    </p>
    <div class="flex justify-end gap-2">
      <PageButton kind="quiet" @click="emit('cancel')">Cancel</PageButton>
      <PageButton kind="main" type="submit">Save</PageButton>
    </div>
  </form>
</template>

<script setup lang="ts">
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import { computed } from 'vue'
import type { StepFilter } from '@open-requests/core/pageState'
import type { StepChoice } from '@open-requests/core/pageView'

const { steps } = defineProps<{ steps: StepChoice[] }>()
const emit = defineEmits<{ choose: [step: StepFilter] }>()

const chosenStep = computed(() => steps.find(({ isSelected }) => isSelected)?.step)

const choose = (value: unknown) => {
  const choice = steps.find(({ step }) => step === value)
  if (choice) emit('choose', choice.step)
}
</script>

<template>
  <ToggleGroupRoot
    type="single"
    :model-value="chosenStep"
    aria-label="Show"
    class="flex flex-wrap gap-1"
    @update:model-value="choose"
  >
    <ToggleGroupItem
      v-for="{ step, label, count } in steps"
      :key="step"
      :value="step"
      class="min-h-11 rounded-md px-3.5 text-detail font-semibold tabular-nums transition-colors hover:bg-selected data-[state=on]:bg-action data-[state=on]:text-surface"
    >
      {{ label }} ({{ count }})
    </ToggleGroupItem>
  </ToggleGroupRoot>
</template>

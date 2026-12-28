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
    aria-label="Next step"
    class="flex gap-1.5 md:max-lg:grid md:max-lg:grid-cols-2"
    @update:model-value="choose"
  >
    <ToggleGroupItem
      v-for="{ step, label, count } in steps"
      :key="step"
      :value="step"
      class="flex min-h-11 flex-1 flex-col items-center justify-center rounded-lg border border-strong-line bg-surface px-0.5 text-caption leading-tight transition-colors hover:border-quiet-ink data-[state=on]:border-ink data-[state=on]:bg-ink data-[state=on]:font-semibold data-[state=on]:text-surface md:max-lg:min-h-9 md:max-lg:flex-row md:max-lg:gap-1.5 wide:min-h-8 wide:flex-none wide:flex-row wide:gap-1 wide:rounded-full wide:px-2.5"
    >
      <span>{{ label }}</span>
      <span>{{ count }}</span>
    </ToggleGroupItem>
  </ToggleGroupRoot>
</template>

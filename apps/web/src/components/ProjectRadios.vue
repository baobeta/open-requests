<script setup lang="ts">
import { Check } from '@lucide/vue'
import { RadioGroupIndicator, RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { computed, useId } from 'vue'
import type { ProjectChoice } from '@open-requests/core/pageView'

const { projects } = defineProps<{ projects: ProjectChoice[] }>()
const emit = defineEmits<{ choose: [project: string | null] }>()

const headingId = useId()
const chosenLabel = computed(() => projects.find(({ isSelected }) => isSelected)?.label)

const choose = (label: unknown) => {
  const choice = projects.find((project) => project.label === label)
  if (choice) emit('choose', choice.project)
}
</script>

<template>
  <div class="border-t border-pine-line pt-4">
    <p :id="headingId" class="px-2.5 pb-1.5 text-caption font-medium text-pine-quiet-ink">Projects</p>
    <RadioGroupRoot :model-value="chosenLabel" :aria-labelledby="headingId" class="grid" @update:model-value="choose">
      <RadioGroupItem
        v-for="{ label, count } in projects"
        :key="label"
        :value="label"
        class="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:text-surface data-[state=checked]:font-semibold data-[state=checked]:text-surface"
      >
        <span class="size-4 shrink-0" aria-hidden="true">
          <RadioGroupIndicator as-child><Check :size="16" :stroke-width="3" /></RadioGroupIndicator>
        </span>
        <span class="min-w-0 flex-1 wrap-anywhere">{{ label }}</span>
        <span class="tabular-nums">{{ count }}</span>
      </RadioGroupItem>
    </RadioGroupRoot>
  </div>
</template>

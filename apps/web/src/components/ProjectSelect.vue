<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { computed, useId } from 'vue'
import type { ProjectChoice } from '@open-requests/core/pageView'

const { projects } = defineProps<{ projects: ProjectChoice[] }>()
const emit = defineEmits<{ choose: [project: string | null] }>()

const selectId = useId()
const chosenProject = computed({
  get: () => projects.find(({ isSelected }) => isSelected)?.project ?? null,
  set: (project) => emit('choose', project),
})
</script>

<template>
  <div class="flex min-w-0 items-center gap-2">
    <label :for="selectId" class="text-caption text-pine-quiet-ink max-md:sr-only">Project</label>
    <span class="relative min-w-0">
      <select
        :id="selectId"
        v-model="chosenProject"
        class="min-h-11 w-full appearance-none truncate rounded-lg border border-pine-quiet-ink bg-pine py-1.5 pr-9 pl-3 text-field font-semibold text-surface md:min-h-9 md:text-detail"
      >
        <option v-for="{ project, label, count } in projects" :key="label" :value="project">
          {{ label }} ({{ count }})
        </option>
      </select>
      <ChevronDown
        class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-surface"
        :size="16"
        aria-hidden="true"
      />
    </span>
  </div>
</template>

<script setup lang="ts">
import type { ViewName } from '@open-requests/core/pageState'
import type { PageView } from '@open-requests/core/pageView'
import { LIST_TITLE_ID } from '../composables/useSteadyFocus.ts'
import ProjectSelect from './ProjectSelect.vue'

defineProps<{ view: PageView }>()
const emit = defineEmits<{ chooseView: [view: ViewName]; chooseProject: [project: string | null] }>()
</script>

<template>
  <header class="flex flex-wrap items-center gap-x-6 gap-y-3">
    <div class="flex min-w-0 flex-wrap items-baseline gap-x-5 gap-y-0.5">
      <h1 :id="LIST_TITLE_ID" tabindex="-1" class="text-heading font-bold tracking-tight outline-none">{{ view.title }}</h1>
      <p class="text-quiet-ink tabular-nums wrap-anywhere">{{ view.summary }}</p>
    </div>
    <div class="flex flex-wrap items-center gap-x-5 gap-y-2 md:ml-auto">
      <nav v-if="view.views.length > 0" aria-label="Lists">
        <ul class="flex flex-wrap gap-x-4">
          <li v-for="choice in view.views" :key="choice.view">
            <button
              type="button"
              class="min-h-11 border-b-2 text-detail tabular-nums md:min-h-9"
              :class="
                choice.isSelected
                  ? 'border-action font-semibold text-ink'
                  : 'border-transparent text-quiet-ink hover:border-strong-line hover:text-ink'
              "
              :aria-current="choice.isSelected ? 'true' : undefined"
              @click="emit('chooseView', choice.view)"
            >
              {{ choice.label }} ({{ choice.count }})
            </button>
          </li>
        </ul>
      </nav>
      <ProjectSelect
        v-if="view.projects.length > 0"
        :projects="view.projects"
        @choose="(project) => emit('chooseProject', project)"
      />
    </div>
  </header>
</template>

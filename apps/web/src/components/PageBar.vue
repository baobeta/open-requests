<script setup lang="ts">
import type { ViewName } from '@open-requests/core/pageState'
import { PAGE_NAME, type PageView } from '@open-requests/core/pageView'
import OriginNotes from './OriginNotes.vue'
import ProjectSelect from './ProjectSelect.vue'

defineProps<{ view: PageView | null; isWide: boolean }>()
const emit = defineEmits<{ chooseView: [view: ViewName]; chooseProject: [project: string | null] }>()
</script>

<template>
  <header
    class="on-pine flex flex-wrap items-center gap-x-5 gap-y-1.5 bg-pine px-4 pt-2.5 text-pine-ink md:px-5 md:py-2"
    :class="{ 'pb-2.5': !view }"
  >
    <p class="text-lead font-bold text-surface">{{ PAGE_NAME }}</p>
    <ProjectSelect
      v-if="view && view.projects.length > 0"
      :projects="view.projects"
      class="max-lg:ml-auto"
      @choose="(project) => emit('chooseProject', project)"
    />
    <div class="min-w-0 empty:hidden max-lg:ml-auto"><slot /></div>
    <OriginNotes v-if="view && !isWide" :notes="view.origin" look="titles" class="w-full" />
    <nav v-if="view" aria-label="Views" class="max-lg:w-full lg:ml-auto">
      <ul class="flex gap-1">
        <li v-for="choice in view.views" :key="choice.view" class="flex-1 md:flex-none">
          <button
            type="button"
            class="flex h-full w-full flex-col-reverse items-center justify-end border-b-3 px-1 pt-2 pb-1.5 text-center text-caption leading-tight md:flex-row md:gap-2 md:rounded-lg md:border-0 md:px-2.5 md:py-2 md:text-detail"
            :class="
              choice.isSelected
                ? 'border-surface font-semibold text-surface md:bg-pine-selected'
                : 'border-transparent hover:text-surface'
            "
            :aria-current="choice.isSelected ? 'true' : undefined"
            @click="emit('chooseView', choice.view)"
          >
            <span>{{ choice.label }}</span>
            <span class="text-lead tabular-nums md:text-detail">{{ choice.count }}</span>
          </button>
        </li>
      </ul>
    </nav>
  </header>
</template>

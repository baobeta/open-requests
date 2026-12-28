<script setup lang="ts">
import type { ViewName } from '@open-requests/core/pageState'
import { PAGE_NAME, type PageView } from '@open-requests/core/pageView'
import OriginNotes from './OriginNotes.vue'
import ProjectRadios from './ProjectRadios.vue'
import { VIEW_ICONS } from './viewIcons.ts'

defineProps<{ view: PageView | null }>()
const emit = defineEmits<{ chooseView: [view: ViewName]; chooseProject: [project: string | null] }>()
</script>

<template>
  <header class="on-pine flex min-h-0 flex-col bg-pine pt-5.5 pb-5 text-detail text-pine-ink">
    <p class="px-5.5 pb-3 text-lead font-bold text-surface">{{ PAGE_NAME }}</p>
    <div class="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-3 py-2 scheme-dark">
      <nav v-if="view" aria-label="Views">
        <ul class="grid gap-0.5">
          <li v-for="choice in view.views" :key="choice.view">
            <button
              type="button"
              class="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left"
              :class="choice.isSelected ? 'bg-pine-selected font-semibold text-surface' : 'hover:text-surface'"
              :aria-current="choice.isSelected ? 'true' : undefined"
              @click="emit('chooseView', choice.view)"
            >
              <component :is="VIEW_ICONS[choice.view]" class="shrink-0" :size="16" aria-hidden="true" />
              <span class="flex-1">{{ choice.label }}</span>
              <span class="tabular-nums">{{ choice.count }}</span>
            </button>
          </li>
        </ul>
      </nav>
      <ProjectRadios
        v-if="view && view.projects.length > 0"
        :projects="view.projects"
        @choose="(project) => emit('chooseProject', project)"
      />
    </div>
    <div class="px-3 pt-3 empty:hidden"><slot /></div>
    <OriginNotes v-if="view" :notes="view.origin" class="px-5.5 pt-3" />
  </header>
</template>

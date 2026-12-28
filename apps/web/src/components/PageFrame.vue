<script setup lang="ts">
import type { ViewName } from '@open-requests/core/pageState'
import type { PageView } from '@open-requests/core/pageView'
import { useScreenSize } from '../composables/useScreenSize.ts'
import OriginNotes from './OriginNotes.vue'
import PageBar from './PageBar.vue'
import PageRail from './PageRail.vue'

defineProps<{ view: PageView | null }>()
const emit = defineEmits<{ chooseView: [view: ViewName]; chooseProject: [project: string | null] }>()

const { isWide, hasRail } = useScreenSize()
</script>

<template>
  <div class="flex min-h-dvh flex-col md:h-dvh wide:grid wide:grid-cols-[15.25rem_minmax(0,1fr)]">
    <PageRail
      v-if="hasRail"
      :view="view"
      @choose-view="(name) => emit('chooseView', name)"
      @choose-project="(project) => emit('chooseProject', project)"
    >
      <slot name="account" />
    </PageRail>
    <PageBar
      v-else
      :view="view"
      :is-wide="isWide"
      @choose-view="(name) => emit('chooseView', name)"
      @choose-project="(project) => emit('chooseProject', project)"
    >
      <slot name="account" />
    </PageBar>
    <slot />
    <footer v-if="!hasRail && view" class="on-pine bg-pine px-4 py-2.5 md:px-5 md:py-1.5">
      <OriginNotes :notes="view.origin" :look="isWide ? 'in-a-row' : 'full'" />
    </footer>
  </div>
</template>

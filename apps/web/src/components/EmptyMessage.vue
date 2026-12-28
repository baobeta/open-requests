<script setup lang="ts">
import type { Place, ViewName } from '@open-requests/core/pageState'
import type { EmptyAction, EmptyView } from '@open-requests/core/pageView'
import PageButton from './PageButton.vue'
import { VIEW_ICONS } from './viewIcons.ts'

defineProps<{ empty: EmptyView; viewName: ViewName }>()
const emit = defineEmits<{ goTo: [place: Partial<Place>]; fetchEmails: [] }>()

const act = (action: EmptyAction) => ('place' in action ? emit('goTo', action.place) : emit('fetchEmails'))
</script>

<template>
  <div class="grid flex-1 content-start justify-items-center gap-4 px-6 pt-[16vh] pb-12 text-center">
    <span class="grid size-14 place-items-center rounded-full bg-reply text-reply-ink">
      <component :is="VIEW_ICONS[viewName]" :size="26" aria-hidden="true" />
    </span>
    <p class="max-w-sm text-balance [word-spacing:0.06em]">{{ empty.text }}</p>
    <PageButton v-if="empty.action" kind="main" @click="empty.action && act(empty.action)">
      {{ empty.action.label }}
    </PageButton>
  </div>
</template>

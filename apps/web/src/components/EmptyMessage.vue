<script setup lang="ts">
import { computed } from 'vue'
import type { AccountView } from '@open-requests/core/accountView'
import type { Place, ViewName } from '@open-requests/core/pageState'
import type { EmptyView } from '@open-requests/core/pageView'
import FetchButton from './FetchButton.vue'
import PageButton from './PageButton.vue'
import { VIEW_ICONS } from './viewIcons.ts'

const { empty } = defineProps<{ empty: EmptyView; viewName: ViewName; account: AccountView | null }>()
const emit = defineEmits<{ goTo: [place: Partial<Place>]; fetchEmails: [] }>()

const placeToGo = computed(() => (empty.action && 'place' in empty.action ? empty.action.place : null))
</script>

<template>
  <div class="grid flex-1 content-start justify-items-center gap-4 px-6 pt-[16vh] pb-12 text-center">
    <span class="grid size-14 place-items-center rounded-full bg-reply text-reply-ink">
      <component :is="VIEW_ICONS[viewName]" :size="26" aria-hidden="true" />
    </span>
    <p class="max-w-sm text-balance [word-spacing:0.06em]">{{ empty.text }}</p>
    <PageButton v-if="empty.action && placeToGo" kind="main" @click="emit('goTo', placeToGo)">
      {{ empty.action.label }}
    </PageButton>
    <FetchButton v-else-if="empty.action" :account="account" @fetch-emails="emit('fetchEmails')" />
  </div>
</template>

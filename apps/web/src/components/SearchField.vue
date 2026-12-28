<script setup lang="ts">
import { Search } from '@lucide/vue'
import type { SearchView } from '@open-requests/core/pageView'
import { SEARCH_FIELD_ID } from '../composables/useSteadyFocus.ts'

defineProps<{ search: SearchView; hasRows: boolean }>()
const emit = defineEmits<{ search: [words: string] }>()

const readWords = ({ target }: Event) => {
  if (target instanceof HTMLInputElement) emit('search', target.value)
}
</script>

<template>
  <div role="search">
    <div class="relative">
      <Search
        :size="16"
        aria-hidden="true"
        class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-quiet-ink"
      />
      <input
        :id="SEARCH_FIELD_ID"
        type="search"
        :value="search.text"
        aria-label="Search for a name, question or subject"
        placeholder="Name, question or subject"
        autocomplete="off"
        spellcheck="false"
        class="min-h-11 w-full min-w-0 rounded-lg border border-quiet-ink bg-surface pr-3 pl-9 text-field placeholder:text-quiet-ink md:min-h-9 md:text-detail"
        @input="readWords"
      />
    </div>
    <p role="status" class="text-detail text-quiet-ink" :class="hasRows ? { 'mt-1.5': search.result } : 'sr-only'">
      {{ search.result }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'
import type { SourcesView } from '../../../core/draftView.ts'
import MarkedText from './MarkedText.vue'

defineProps<{ sources: SourcesView | null; note: string }>()
</script>

<template>
  <CollapsibleRoot v-slot="{ open }" class="border-t border-line">
    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4.5 py-2">
      <CollapsibleTrigger
        v-if="sources"
        class="-mx-2 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-detail font-semibold text-ask-ink hover:underline md:min-h-8"
      >
        {{ open ? sources.hideLabel : sources.showLabel }}
        <ChevronDown :class="{ 'rotate-180': open }" :size="16" aria-hidden="true" />
      </CollapsibleTrigger>
      <p class="py-1 text-caption text-quiet-ink">{{ note }}</p>
    </div>
    <CollapsibleContent v-if="sources">
      <ul class="grid gap-4 border-t border-line bg-ground px-4.5 py-4 text-detail">
        <li v-for="(source, position) in sources.list" :key="position" class="wrap-anywhere">
          <p>
            <span class="font-semibold">{{ source.title }}</span>
            <span v-if="source.day" class="text-quiet-ink">, {{ source.day }}</span>
          </p>
          <p v-for="(passage, passagePosition) in source.passages" :key="passagePosition" class="mt-1 whitespace-pre-wrap">
            <MarkedText :text="passage" />
          </p>
        </li>
      </ul>
    </CollapsibleContent>
  </CollapsibleRoot>
</template>

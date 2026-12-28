<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'
import type { SourcesView } from '@open-requests/core/draftView'
import MarkedText from './MarkedText.vue'

defineProps<{ sources: SourcesView }>()
</script>

<template>
  <CollapsibleRoot v-slot="{ open }" as-child>
    <div>
      <CollapsibleTrigger class="flex min-h-11 items-center gap-1.5 rounded-md text-left text-detail text-quiet-ink hover:text-ink md:min-h-8">
        <span>{{ sources.label }}</span>
        <ChevronDown class="shrink-0" :class="{ 'rotate-180': open }" :size="16" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul class="mt-1 grid gap-4 rounded-lg border border-line bg-surface px-5 py-4 text-detail">
          <li v-for="(source, position) in sources.list" :key="position">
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
    </div>
  </CollapsibleRoot>
</template>

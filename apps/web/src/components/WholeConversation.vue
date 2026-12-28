<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import { CollapsibleContent, CollapsibleRoot, CollapsibleTrigger } from 'reka-ui'
import type { QuestionView } from '@open-requests/core/pageView'
import EmailCard from './EmailCard.vue'
import MarkedText from './MarkedText.vue'

defineProps<{ conversation: QuestionView['conversation'] }>()
</script>

<template>
  <CollapsibleRoot v-slot="{ open }" :default-open="conversation.isOpenAtFirst" as-child>
    <div class="-my-2">
      <CollapsibleTrigger class="flex min-h-11 items-center gap-1.5 rounded-md text-left text-detail font-semibold text-action hover:underline md:min-h-8">
        <span>{{ open ? conversation.hideLabel : conversation.showLabel }}</span>
        <ChevronDown class="shrink-0" :class="{ 'rotate-180': open }" :size="16" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <p class="mt-1 text-detail text-quiet-ink">Subject: <MarkedText :text="conversation.subject" /></p>
        <ol class="mt-2 mb-3 grid gap-2">
          <li v-for="email in conversation.emails" :key="email.id">
            <EmailCard :email="email" />
          </li>
        </ol>
      </CollapsibleContent>
    </div>
  </CollapsibleRoot>
</template>

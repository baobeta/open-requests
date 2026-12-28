<script setup lang="ts">
import type { Sign } from '@open-requests/core/pageView'

defineProps<{ sign: Sign }>()

const LOOKS: Record<Sign['kind'], string> = {
  reply: 'bg-reply text-reply-ink',
  ask: 'bg-ask text-ask-ink',
  person: 'bg-decide text-decide-ink',
  check: 'bg-surface text-decide-ink ring-1 ring-decide-line ring-inset',
  waiting: 'bg-line text-ink',
  cleared: 'bg-line text-ink',
}
</script>

<template>
  <span class="inline-block rounded-md px-2 py-0.5 text-caption font-semibold wrap-anywhere" :class="LOOKS[sign.kind]">
    {{ sign.text }}
  </span>
</template>

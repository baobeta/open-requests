<script setup lang="ts">
import type { MarkedText } from '@open-requests/core/highlight'

defineProps<{ text: MarkedText }>()
</script>

<template>
  <span
    >{{ text.before
    }}<mark
      v-if="text.question"
      class="bg-highlighter box-decoration-clone py-0.5 text-ink"
      >{{ text.question }}</mark
    >{{ text.after }}</span
  >
</template>

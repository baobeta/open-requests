<script setup lang="ts">
import type { QuestionView } from '@open-requests/core/pageView'
import EmailCard from './EmailCard.vue'
import MarkedText from './MarkedText.vue'

defineProps<{ conversation: QuestionView['conversation'] }>()
</script>

<template>
  <section>
    <h3 class="font-bold">{{ conversation.title }}</h3>
    <p class="mt-0.5 text-detail text-quiet-ink wrap-anywhere">
      Subject: <MarkedText :text="conversation.subject" />
    </p>
    <ol class="mt-3 grid gap-3">
      <li v-for="email in conversation.emails" :key="email.id">
        <EmailCard :email="email" />
      </li>
    </ol>
  </section>
</template>

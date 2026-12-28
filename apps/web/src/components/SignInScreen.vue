<script setup lang="ts">
import { useTitle } from '@vueuse/core'
import { ABOUT_SIGN_IN } from '@open-requests/core/accountView'
import type { Note } from '@open-requests/core/draftView'
import { PAGE_NAME } from '@open-requests/core/pageView'
import { SIGN_IN_TITLE_ID } from '../composables/useSteadyFocus.ts'
import GoogleButton from './GoogleButton.vue'
import NoteBox from './NoteBox.vue'

defineProps<{ notes: Note[] }>()

useTitle(PAGE_NAME)
</script>

<template>
  <main class="grid min-h-dvh place-items-center p-6">
    <div class="grid max-w-md gap-5 rounded-xl border border-line bg-surface px-8 py-7">
      <div>
        <h1 :id="SIGN_IN_TITLE_ID" tabindex="-1" class="w-fit rounded-xs text-heading font-bold">{{ PAGE_NAME }}</h1>
        <p class="mt-2 text-quiet-ink">{{ ABOUT_SIGN_IN }}</p>
      </div>
      <NoteBox v-for="note in notes" :key="note.title" :note="note" role="alert" is-warning />
      <GoogleButton />
    </div>
  </main>
</template>

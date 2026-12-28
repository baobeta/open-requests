<script setup lang="ts">
import { useTitle } from '@vueuse/core'
import type { AccountNote as NoteOfAccount } from '@open-requests/core/accountState'
import { PAGE_NAME } from '@open-requests/core/pageView'
import { SIGN_IN_TITLE_ID } from '../composables/useSteadyFocus.ts'
import AccountNote from './AccountNote.vue'
import GoogleButton from './GoogleButton.vue'

defineProps<{ about: string[]; notes: NoteOfAccount[] }>()

useTitle(PAGE_NAME)
</script>

<template>
  <main class="grid min-h-dvh place-items-center p-6">
    <div class="grid max-w-md gap-5 rounded-xl border border-line bg-surface px-8 py-7">
      <div>
        <h1 :id="SIGN_IN_TITLE_ID" tabindex="-1" class="w-fit rounded-xs text-heading font-bold">{{ PAGE_NAME }}</h1>
        <p v-for="paragraph in about" :key="paragraph" class="mt-2 text-quiet-ink">{{ paragraph }}</p>
      </div>
      <AccountNote v-for="note in notes" :key="note.title" :note="note" />
      <GoogleButton />
    </div>
  </main>
</template>

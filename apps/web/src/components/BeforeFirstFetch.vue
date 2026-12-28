<script setup lang="ts">
import { LoaderCircle } from '@lucide/vue'
import { useTitle } from '@vueuse/core'
import { CHECK_FOR_NEW_EMAIL, type AccountView } from '@open-requests/core/accountView'
import type { Note } from '@open-requests/core/draftView'
import { PAGE_NAME } from '@open-requests/core/pageView'
import AccountNotes from './AccountNotes.vue'
import PageButton from './PageButton.vue'

defineProps<{ message: Note; account: AccountView }>()
const emit = defineEmits<{ fetchEmails: [] }>()

useTitle(PAGE_NAME)
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <header class="on-pine flex items-center justify-between gap-5 bg-pine px-4 py-2 text-pine-ink md:px-5">
      <p class="text-lead font-bold text-surface">{{ PAGE_NAME }}</p>
      <slot />
    </header>
    <main class="grid flex-1 place-items-center p-6">
      <div class="grid max-w-md gap-5 rounded-xl border border-line bg-surface px-8 py-7">
        <div :role="account.isFetching ? 'status' : 'alert'">
          <h1 class="flex items-center gap-2.5 text-heading font-bold">
            <LoaderCircle
              v-if="account.isFetching"
              class="shrink-0 text-action motion-safe:animate-spin"
              :size="22"
              aria-hidden="true"
            />
            {{ message.title }}
          </h1>
          <p class="mt-2 text-quiet-ink">{{ message.text }}</p>
        </div>
        <AccountNotes :account="account" />
        <PageButton v-if="account.canFetch" kind="main" class="w-fit" @click="emit('fetchEmails')">
          {{ CHECK_FOR_NEW_EMAIL }}
        </PageButton>
      </div>
    </main>
  </div>
</template>

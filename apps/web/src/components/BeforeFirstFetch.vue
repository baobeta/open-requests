<script setup lang="ts">
import { CHECK_FOR_NEW_EMAIL, type AccountView } from '@open-requests/core/accountView'
import type { Note } from '@open-requests/core/draftView'
import AccountNotes from './AccountNotes.vue'
import LoadingMessage from './LoadingMessage.vue'
import PageButton from './PageButton.vue'

defineProps<{ message: Note; account: AccountView }>()
const emit = defineEmits<{ fetchEmails: [] }>()
</script>

<template>
  <LoadingMessage :message="message" :is-loading="account.isFetching">
    <AccountNotes :account="account" />
    <PageButton v-if="account.canFetch" kind="main" class="w-fit" @click="emit('fetchEmails')">
      {{ CHECK_FOR_NEW_EMAIL }}
    </PageButton>
  </LoadingMessage>
</template>

<script setup lang="ts">
import type { AccountView } from '@open-requests/core/accountView'
import type { Note } from '@open-requests/core/draftView'
import AccountNotes from './AccountNotes.vue'
import FetchButton from './FetchButton.vue'
import LoadingMessage from './LoadingMessage.vue'

defineProps<{ message: Note; account: AccountView }>()
const emit = defineEmits<{ fetchEmails: [] }>()
</script>

<template>
  <LoadingMessage :message="message" :is-loading="account.isFetching">
    <AccountNotes :account="account" @fetch-emails="emit('fetchEmails')" />
    <FetchButton v-if="account.canFetch" :account="account" @fetch-emails="emit('fetchEmails')" />
  </LoadingMessage>
</template>

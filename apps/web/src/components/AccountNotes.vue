<script setup lang="ts">
import type { AccountView } from '@open-requests/core/accountView'
import AccountNote from './AccountNote.vue'
import FetchButton from './FetchButton.vue'
import GoogleButton from './GoogleButton.vue'

defineProps<{ account: AccountView }>()
const emit = defineEmits<{ fetchEmails: [] }>()
</script>

<template>
  <AccountNote v-for="note in account.notes" :key="note.title" :note="note" class="max-w-xl">
    <FetchButton
      v-if="note.canTryAgain"
      :account="account"
      kind="quiet"
      class="mt-2"
      @fetch-emails="emit('fetchEmails')"
    >
      Try again
    </FetchButton>
  </AccountNote>
  <GoogleButton v-if="account.mustSignIn" />
</template>

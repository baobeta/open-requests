<script setup lang="ts">
import type { AccountView } from '@open-requests/core/accountView'
import AccountNote from './AccountNote.vue'
import GoogleButton from './GoogleButton.vue'

defineProps<{ account: AccountView }>()
</script>

<template>
  <AccountNote v-for="note in account.notes" :key="note.title" :note="note" class="max-w-xl" />
  <GoogleButton v-if="account.mustSignIn" />
</template>

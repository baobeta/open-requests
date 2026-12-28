<script setup lang="ts">
import type { AccountView } from '@open-requests/core/accountView'
import GoogleButton from './GoogleButton.vue'
import NoteBox from './NoteBox.vue'

defineProps<{ account: AccountView }>()
</script>

<template>
  <NoteBox v-for="note in account.notes" :key="note.title" :note="note" class="max-w-xl" role="alert" is-warning />
  <GoogleButton v-if="account.mustSignIn" />
</template>

<script setup lang="ts">
import type { AccountNote } from '@open-requests/core/accountState'
import NoteBox from './NoteBox.vue'

defineProps<{ note: AccountNote }>()
</script>

<template>
  <NoteBox :note="note" :role="note.isInformation ? 'status' : 'alert'" :is-warning="!note.isInformation"
    ><slot
  /></NoteBox>
</template>

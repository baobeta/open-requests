<script setup lang="ts">
import type { Note } from '@open-requests/core/draftView'
import NoteBox from './NoteBox.vue'
import PageButton from './PageButton.vue'

defineProps<{ problems: Note[] }>()
const emit = defineEmits<{ tryAgain: [] }>()
</script>

<template>
  <NoteBox v-for="problem in problems" :key="problem.title" :note="problem" class="max-w-xl" role="alert" is-warning />
  <PageButton v-if="problems.length > 0" kind="quiet" class="w-fit" @click="emit('tryAgain')">Try again</PageButton>
</template>

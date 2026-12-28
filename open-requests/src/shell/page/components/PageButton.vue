<script setup lang="ts">
export type ButtonKind = 'main' | 'quiet'

const { type = 'button' } = defineProps<{ kind: ButtonKind; type?: 'button' | 'submit' }>()
const emit = defineEmits<{ click: [event: MouseEvent] }>()

const LOOKS: Record<ButtonKind, string> = {
  main: 'border-action bg-action text-surface hover:border-action-strong hover:bg-action-strong',
  quiet: 'border-strong-line bg-surface text-ink hover:border-quiet-ink hover:bg-ground',
}
</script>

<template>
  <button
    :type="type"
    class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-detail leading-tight font-semibold transition-colors md:min-h-9"
    :class="LOOKS[kind]"
    @click="(event) => emit('click', event)"
  >
    <slot />
  </button>
</template>

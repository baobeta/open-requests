<script setup lang="ts">
export type ButtonKind = 'main' | 'outline'

const { type = 'button' } = defineProps<{ kind: ButtonKind; type?: 'button' | 'submit' }>()

const LOOKS: Record<ButtonKind, string> = {
  main: 'border-action bg-action text-surface hover:border-action-strong hover:bg-action-strong',
  outline: 'border-action bg-surface text-action hover:bg-selected',
}
</script>

<template>
  <button
    :type="type"
    class="inline-flex min-h-11 max-w-full min-w-0 items-center justify-center gap-1.5 rounded-md border-2 px-5 py-1.5 leading-tight font-semibold wrap-anywhere transition-colors"
    :class="LOOKS[kind]"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
import { CHECK_FOR_NEW_EMAIL, type AccountView } from '@open-requests/core/accountView'
import PageButton, { type ButtonKind } from './PageButton.vue'

const { account, kind = 'main' } = defineProps<{
  account: Pick<AccountView, 'fetchWait'> | null
  kind?: ButtonKind
}>()
const emit = defineEmits<{ fetchEmails: [] }>()

const fetchUnlessWaiting = () => {
  if (!account?.fetchWait) emit('fetchEmails')
}
</script>

<template>
  <div class="grid justify-items-[inherit] gap-1.5">
    <PageButton :kind="kind" class="w-fit" :aria-disabled="Boolean(account?.fetchWait)" @click="fetchUnlessWaiting">
      <slot>{{ CHECK_FOR_NEW_EMAIL }}</slot>
    </PageButton>
    <p v-if="account?.fetchWait" class="text-detail text-quiet-ink">{{ account.fetchWait }}</p>
  </div>
</template>

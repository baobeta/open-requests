<script setup lang="ts">
import { CHECK_FOR_NEW_EMAIL, type AccountView } from '@open-requests/core/accountView'
import PageButton from './PageButton.vue'

const { account } = defineProps<{ account: Pick<AccountView, 'fetchWait'> | null }>()
const emit = defineEmits<{ fetchEmails: [] }>()

const fetchUnlessWaiting = () => {
  if (!account?.fetchWait) emit('fetchEmails')
}
</script>

<template>
  <div class="grid justify-items-[inherit] gap-1.5">
    <PageButton kind="main" class="w-fit" :aria-disabled="Boolean(account?.fetchWait)" @click="fetchUnlessWaiting">
      {{ CHECK_FOR_NEW_EMAIL }}
    </PageButton>
    <p v-if="account?.fetchWait" class="text-detail text-quiet-ink">{{ account.fetchWait }}</p>
  </div>
</template>

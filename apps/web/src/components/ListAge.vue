<script setup lang="ts">
import { RefreshCw } from '@lucide/vue'
import { computed } from 'vue'
import { CHECK_FOR_NEW_EMAIL, type AccountView } from '@open-requests/core/accountView'

const { account } = defineProps<{ account: AccountView }>()
const emit = defineEmits<{ fetchEmails: [] }>()

const isBlocked = computed(() => !account.canFetch || account.fetchWait !== null)

const fetchUnlessBlocked = () => {
  if (!isBlocked.value) emit('fetchEmails')
}
</script>

<template>
  <div class="flex items-center gap-1 text-detail text-quiet-ink">
    <p>{{ account.status }}</p>
    <button
      type="button"
      :aria-label="CHECK_FOR_NEW_EMAIL"
      :title="account.fetchWait ?? CHECK_FOR_NEW_EMAIL"
      :aria-disabled="isBlocked"
      class="grid size-11 place-items-center rounded-lg text-action hover:bg-line aria-disabled:cursor-default aria-disabled:text-quiet-ink aria-disabled:hover:bg-transparent md:size-8"
      @click="fetchUnlessBlocked"
    >
      <RefreshCw :class="{ 'motion-safe:animate-spin': account.isFetching }" :size="15" aria-hidden="true" />
    </button>
  </div>
</template>

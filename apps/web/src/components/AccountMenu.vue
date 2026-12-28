<script setup lang="ts">
import { ChevronDown, CircleUser, LoaderCircle, LogOut, RefreshCw, Trash2 } from '@lucide/vue'
import { unrefElement } from '@vueuse/core'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from 'reka-ui'
import { ref, useId, useTemplateRef, watch } from 'vue'
import { CHECK_FOR_NEW_EMAIL, DELETE_AND_SIGN_OUT, type AccountView } from '@open-requests/core/accountView'
import DeleteQuestion from './DeleteQuestion.vue'

const { account } = defineProps<{ account: AccountView }>()
const emit = defineEmits<{ fetchEmails: []; signOut: []; deleteEverything: [] }>()

const SPACE_TO_SCREEN_EDGE = 16
const ITEM_LOOK =
  'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-detail outline-none data-disabled:cursor-default data-disabled:text-quiet-ink data-highlighted:bg-reply md:min-h-9'

const statusId = useId()
const isAskingToDelete = ref(false)
const menuButton = useTemplateRef('menu-button')

watch(
  () => account.isDeleting,
  (isDeleting) => {
    if (!isDeleting) isAskingToDelete.value = false
  },
)

const focusMenuButton = () => unrefElement(menuButton)?.focus()
</script>

<template>
  <p :id="statusId" class="sr-only">{{ account.status }}</p>
  <DropdownMenuRoot :modal="false">
    <DropdownMenuTrigger
      ref="menu-button"
      :aria-describedby="statusId"
      class="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg border border-pine-quiet-ink bg-pine px-3 text-left text-detail font-semibold text-surface md:min-h-9"
    >
      <component
        :is="account.isFetching ? LoaderCircle : CircleUser"
        class="shrink-0"
        :class="{ 'motion-safe:animate-spin': account.isFetching }"
        :size="16"
        aria-hidden="true"
      />
      <span class="min-w-0 truncate">{{ account.address }}</span>
      <ChevronDown class="ml-auto shrink-0" :size="16" aria-hidden="true" />
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        align="end"
        :side-offset="6"
        :collision-padding="SPACE_TO_SCREEN_EDGE"
        class="z-20 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-strong-line bg-surface p-1.5 shadow-floating motion-safe:animate-appear"
      >
        <DropdownMenuLabel class="grid gap-1 px-2.5 py-2 text-caption text-quiet-ink">
          <span class="font-semibold text-ink">{{ account.status }}</span>
          <span>{{ account.background }}</span>
        </DropdownMenuLabel>
        <DropdownMenuItem
          :class="ITEM_LOOK"
          :disabled="!account.canFetch || account.fetchWait !== null"
          @select="emit('fetchEmails')"
        >
          <RefreshCw class="shrink-0" :size="16" aria-hidden="true" />
          <span :class="{ 'py-1.5': account.fetchWait }">
            {{ CHECK_FOR_NEW_EMAIL }}
            <span v-if="account.fetchWait" class="block text-caption">{{ account.fetchWait }}</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem :class="ITEM_LOOK" @select="emit('signOut')">
          <LogOut :size="16" aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
        <DropdownMenuSeparator class="my-1.5 h-px bg-line" />
        <DropdownMenuItem :class="[ITEM_LOOK, 'text-long-wait']" @select="isAskingToDelete = true">
          <Trash2 :size="16" aria-hidden="true" />
          {{ DELETE_AND_SIGN_OUT }}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
  <DeleteQuestion
    v-model="isAskingToDelete"
    :is-deleting="account.isDeleting"
    @confirm="emit('deleteEverything')"
    @closed="focusMenuButton"
  />
</template>

import { CircleCheck, Hourglass, Inbox, TriangleAlert } from '@lucide/vue'
import type { Component } from 'vue'
import type { ViewName } from '../../../core/pageState.ts'

export const VIEW_ICONS: Record<ViewName, Component> = {
  open: Inbox,
  waiting: Hourglass,
  cleared: CircleCheck,
  'not-checked': TriangleAlert,
}

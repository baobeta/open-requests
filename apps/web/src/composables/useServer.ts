import { createEventHook, createFetch } from '@vueuse/core'
import { NO_SESSION } from '@open-requests/core/localServer'
import type { ServerAnswer } from '@open-requests/core/markMessages'

const { on: onSessionEnd, trigger: endSession } = createEventHook<void>()

const useServerFetch = createFetch({
  options: {
    onFetchError: (context) => {
      if (context.response?.status === NO_SESSION.status) void endSession()
      return context
    },
  },
})

export { onSessionEnd }

export const askServer = async (path: string, options: RequestInit = {}): Promise<ServerAnswer> => {
  const { data, statusCode } = await useServerFetch(path, options).text()
  return { status: statusCode.value, text: data.value }
}

export const sendChange = (
  path: string,
  { method, body = '{}' }: { method: 'POST' | 'PUT' | 'DELETE'; body?: string },
): Promise<ServerAnswer> =>
  askServer(path, { method, body, headers: { 'Content-Type': 'application/json' }, keepalive: true })

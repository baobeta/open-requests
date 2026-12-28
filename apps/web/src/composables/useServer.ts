import { createEventHook, createFetch } from '@vueuse/core'
import { NO_SESSION, OTHER_PERSON, SHOWN_PERSON_HEADER } from '@open-requests/core/localServer'
import type { ServerAnswer } from '@open-requests/core/markMessages'

const { on: onSessionEnd, trigger: endSession } = createEventHook<void>()

const { on: onOtherPerson, trigger: meetOtherPerson } = createEventHook<{ wasClickRefused: boolean }>()

export type ShownPerson = string | null

const useServerFetch = createFetch({
  options: {
    updateDataOnError: true,
    onFetchError: (context) => {
      if (context.response?.status === NO_SESSION.status) void endSession()
      return context
    },
  },
})

export { onOtherPerson, onSessionEnd }

export const askServer = async (
  path: string,
  personId: ShownPerson,
  options: RequestInit = {},
): Promise<ServerAnswer> => {
  const headers = new Headers(options.headers)
  if (personId !== null) headers.set(SHOWN_PERSON_HEADER, personId)
  const { data, statusCode } = await useServerFetch(path, { ...options, headers }).text()
  if (statusCode.value === OTHER_PERSON.status) void meetOtherPerson({ wasClickRefused: options.method !== undefined })
  return { status: statusCode.value, text: data.value }
}

export const sendChange = (
  path: string,
  personId: ShownPerson,
  { method, body = '{}' }: { method: 'POST' | 'PUT' | 'DELETE'; body?: string },
): Promise<ServerAnswer> =>
  askServer(path, personId, { method, body, headers: { 'Content-Type': 'application/json' }, keepalive: true })

import { z } from 'zod'

const requestEntry = z.object({
  event: z.literal('request'),
  method: z.string(),
  route: z.string(),
  status: z.number().nullable(),
  durationInMilliseconds: z.number(),
})

const reportEntry = z.object({ event: z.literal('report'), text: z.string() })

const logEntry = z.discriminatedUnion('event', [requestEntry, reportEntry])

export type LogEntry = z.infer<typeof logEntry>

export const LEFT_OUT_ENTRY: LogEntry = {
  event: 'report',
  text: 'A library reported a problem. Its text is left out, because it could hold private words',
}

export const chooseLogEntry = (given: unknown, isProblem: boolean): LogEntry | null => {
  const { success, data } = logEntry.safeParse(given)
  if (success) return data
  return isProblem ? LEFT_OUT_ENTRY : null
}

export const reportUnexpectedEnd = (cause: string): string =>
  `The program ends because of an unexpected error (${cause})`

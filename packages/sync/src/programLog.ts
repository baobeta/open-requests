import { nameCause } from '@open-requests/store/errorCause'
import { chooseLogEntry, reportUnexpectedEnd } from '@open-requests/core/logEntry'
import { levels, pino, stdTimeFunctions, type DestinationStream, type Logger } from 'pino'

export type Report = (text: string) => void

export const createProgramLog = (destination?: DestinationStream): Logger =>
  pino(
    {
      base: null,
      timestamp: stdTimeFunctions.isoTime,
      formatters: { level: (label) => ({ level: label }) },
      hooks: {
        logMethod([given], method, level) {
          const entry = chooseLogEntry(given, level >= (levels.values.warn ?? 0))
          if (entry !== null) method.call(this, entry)
        },
      },
    },
    destination ?? pino.destination({ sync: true }),
  )

export const createReport =
  (log: Pick<Logger, 'error'>): Report =>
  (text) =>
    log.error({ event: 'report', text })

export const endOnUnexpectedError = (report: Report): void => {
  process.on('uncaughtException', (error) => {
    report(reportUnexpectedEnd(nameCause(error)))
    process.exit(1)
  })
}

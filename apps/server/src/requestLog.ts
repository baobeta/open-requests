import { randomUUID } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { LogController, type FastifyBaseLogger, type FastifyReply, type FastifyRequest } from 'fastify'
import type { LogEntry } from '@open-requests/core/logEntry'

export const UNKNOWN_ADDRESS = 'An unknown address'

export const makeRequestId = (): string => randomUUID()

const describeAnswer = (
  { method = '', route }: { method: string | undefined; route: string },
  status: number | null,
  startedAt: number,
): LogEntry => ({
  event: 'request',
  method,
  route,
  status,
  durationInMilliseconds: Math.round(performance.now() - startedAt),
})

export class OneLinePerRequest extends LogController {
  constructor() {
    super({ requestIdLogLabel: 'requestId' })
  }

  override incomingRequest(request: FastifyRequest, { raw }: FastifyReply): void {
    const startedAt = performance.now()
    let isWritten = false
    const writeLine = (status: number | null): void => {
      if (isWritten) return
      isWritten = true
      const route = request.routeOptions.url ?? UNKNOWN_ADDRESS
      request.log.info(describeAnswer({ method: request.method, route }, status, startedAt))
    }
    raw.once('finish', () => writeLine(raw.statusCode))
    raw.once('close', () => writeLine(null))
  }

  override requestCompleted(): void {}
}

export const logAnswerWithoutRoute = (log: FastifyBaseLogger, { method }: IncomingMessage, status: number): void =>
  log
    .child({ requestId: makeRequestId() })
    .info(describeAnswer({ method, route: UNKNOWN_ADDRESS }, status, performance.now()))

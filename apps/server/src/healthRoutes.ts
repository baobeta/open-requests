import type { FastifyInstance } from 'fastify'
import { decideReadiness, HEALTH_PATH, READY_PATH, RUNNING, type Readiness } from '@open-requests/core/health'
import { describeFailedAnswer } from '@open-requests/core/localServer'
import type { Jobs } from '@open-requests/store/jobs'
import type { Database } from '@open-requests/store/openDatabase'
import { createReport } from '@open-requests/sync/programLog'

export type HealthParts = {
  readState: Database['readState']
  readNextDue: Jobs['readNextDue']
  readCurrentTime: () => Date
}

const READY = 200
const NOT_READY = 503

export const createHealthQuestion = ({ readState, readNextDue, readCurrentTime }: HealthParts) => {
  let running: Promise<Readiness> | null = null
  const ask = async (): Promise<Readiness> => {
    try {
      return decideReadiness(await readState(), await readNextDue(), readCurrentTime())
    } finally {
      running = null
    }
  }
  return (): Promise<Readiness> => (running ??= ask())
}

export const addHealthRoutes = (server: FastifyInstance, parts: HealthParts): void => {
  const askForReadiness = createHealthQuestion(parts)
  server.get(HEALTH_PATH, async () => RUNNING)
  server.get(READY_PATH, async (request, reply) => {
    const { cause, answer } = await askForReadiness()
    if (cause !== null) createReport(request.log)(describeFailedAnswer(READY_PATH, cause))
    return reply.code(answer.isReady ? READY : NOT_READY).send(answer)
  })
}

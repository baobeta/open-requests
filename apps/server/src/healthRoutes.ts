import type { FastifyInstance } from 'fastify'
import { decideReadiness, HEALTH_PATH, READY_PATH, RUNNING, type Readiness } from '@open-requests/core/health'
import { describeFailedAnswer } from '@open-requests/core/localServer'
import type { ServerSettings } from '@open-requests/core/serverSettings'
import type { Jobs } from '@open-requests/store/jobs'
import type { Database } from '@open-requests/store/openDatabase'
import { createReport } from '@open-requests/sync/programLog'

export type HealthParts = {
  readState: Database['readState']
  readNextDue: Jobs['readNextDue']
  readSignOfLife: Jobs['readSignOfLife'] | null
  settings: Pick<ServerSettings, 'checkEveryMinutes'>
  readCurrentTime: () => Date
}

const READY = 200
const NOT_READY = 503

export const createHealthQuestion = ({
  readState,
  readNextDue,
  readSignOfLife,
  settings: { checkEveryMinutes },
  readCurrentTime,
}: HealthParts) => {
  let running: Promise<Readiness> | null = null
  const ask = async (): Promise<Readiness> => {
    try {
      const state = await readState()
      const nextDue = await readNextDue()
      const signOfLife = readSignOfLife === null ? null : await readSignOfLife()
      return decideReadiness(state, { nextDue, signOfLife, checkEveryMinutes }, readCurrentTime())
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

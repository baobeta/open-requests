import { daysBetween } from './domain/dates'
import type { ClientRequest, Settings } from './domain/types'

/** Calendar days from arrival to the last thing that happened, for one shared scale. */
export function spanOf(request: ClientRequest, settings: Settings): number {
  if (!request.received) return 0
  const end = request.fullAnswer || settings.checkDate || request.received
  const last = [end, request.needed, request.firstReply].reduce((a, b) => (a > b ? a : b))
  return Math.max(0, daysBetween(request.received, last))
}

/**
 * One request as a line from arrival to answer. Every line starts at the same
 * place, so the lengths of all requests can be compared by eye.
 */
export function Timeline({ request, settings, scale }: { request: ClientRequest; settings: Settings; scale: number }) {
  if (!request.received || !settings.checkDate) return <div className="timeline" aria-hidden="true" />
  const end = request.fullAnswer || settings.checkDate
  const at = (date: string) => `${Math.min(100, Math.max(0, (daysBetween(request.received, date) / scale) * 100))}%`
  const width = (from: string, to: string) => `${Math.max(0, (Math.min(scale, daysBetween(request.received, to)) - daysBetween(request.received, from)) / scale) * 100}%`
  const replied = request.firstReply && request.firstReply < end ? request.firstReply : end
  const lateFrom = request.needed && request.needed < end ? request.needed : null

  return (
    <div className="timeline" aria-hidden="true">
      <span className="silent" style={{ left: 0, width: width(request.received, replied) }} />
      <span className="working" style={{ left: at(replied), width: width(replied, end) }} />
      {lateFrom && <span className="overdue" style={{ left: at(lateFrom), width: width(lateFrom, end) }} />}
      {request.needed && <span className="needed" style={{ left: at(request.needed) }} />}
      {request.fullAnswer && <span className="answered" style={{ left: at(request.fullAnswer) }} />}
    </div>
  )
}

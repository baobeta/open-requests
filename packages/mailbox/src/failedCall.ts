import { readFailedCall } from '@open-requests/core/claudeCall'
import type { FailedCall } from '@open-requests/core/threadChecks'
import { nameCause } from '@open-requests/store/errorCause'

export const describeFailedCall = (error: unknown): FailedCall => readFailedCall(error, nameCause(error))

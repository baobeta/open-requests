import type { FailedCall } from '@open-requests/core/threadChecks'
import { nameCause } from '@open-requests/store/errorCause'

export const readFailedCall = (error: unknown): FailedCall => ({
  status: error instanceof Error && 'status' in error && typeof error.status === 'number' ? error.status : null,
  cause: nameCause(error),
})

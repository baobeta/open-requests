import { APIConnectionTimeoutError, APIUserAbortError } from '@anthropic-ai/sdk'
import { NO_ANSWER_IN_TIME, readFailedCall } from '@open-requests/core/claudeCall'
import type { FailedCall } from '@open-requests/core/threadChecks'
import { nameCause } from '@open-requests/store/errorCause'

const hasTimeRunOut = (error: unknown): boolean =>
  error instanceof APIConnectionTimeoutError || error instanceof APIUserAbortError

export const describeFailedCall = (error: unknown): FailedCall =>
  readFailedCall(error, hasTimeRunOut(error) ? NO_ANSWER_IN_TIME : nameCause(error))

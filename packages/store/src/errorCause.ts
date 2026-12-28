const UNKNOWN_CAUSE = 'unknown cause'

const hasCode = (error: unknown): error is { code: string } =>
  typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'

export const nameCause = (error: unknown): string => {
  if (hasCode(error)) return error.code
  return error instanceof Error && error.cause !== undefined ? nameCause(error.cause) : UNKNOWN_CAUSE
}

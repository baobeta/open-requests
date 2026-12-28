const UNKNOWN_CAUSE = 'unknown cause'

const hasCode = (error: unknown): error is { code: string } =>
  typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'

export const nameCause = (error: unknown): string => (hasCode(error) ? error.code : UNKNOWN_CAUSE)

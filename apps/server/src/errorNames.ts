export type ServerError = { code?: string; statusCode?: number }

export const nameError = (error: unknown): string =>
  error instanceof Error ? ((error as ServerError).code ?? error.name) : 'unknown error'

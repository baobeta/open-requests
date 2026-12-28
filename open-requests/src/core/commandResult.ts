export type Failure = { outcome: 'failed'; reason: string }

export type CommandResult = { outcome: 'done'; text: string } | Failure

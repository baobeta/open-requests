export type Failure = { outcome: 'failed'; reason: string }

export type ReadFailure = Failure & { mustFetchAgain?: true }

export type CommandResult = { outcome: 'done'; text: string } | Failure

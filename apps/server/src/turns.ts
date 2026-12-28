export type TakeTurn = <Result>(person: string, work: () => Promise<Result>) => Promise<Result>

export const createTurns = (): TakeTurn => {
  const lastTurns = new Map<string, Promise<unknown>>()
  return async (person, work) => {
    const turn = Promise.allSettled([lastTurns.get(person)]).then(work)
    lastTurns.set(person, turn)
    try {
      return await turn
    } finally {
      if (lastTurns.get(person) === turn) lastTurns.delete(person)
    }
  }
}

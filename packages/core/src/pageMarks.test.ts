import { describe, expect, test } from 'vite-plus/test'
import type { SavedMark, SavedMarks } from './markChange.ts'
import type { Mark } from './marks.ts'
import {
  addBrowserMarks,
  adoptAnswer,
  adoptLoadedMarks,
  changeMarkOnPage,
  chooseMarkToSend,
  dropSentBrowserMarks,
  hasUnsavedChange,
  keepTheirs,
  replaceTheirs,
  sendFailedSavesAgain,
  showSavedMarks,
  type MarksOnPage,
  type MarkToSend,
} from './pageMarks.ts'

const answered: Mark = { kind: 'answered' }
const waiting: Mark = { kind: 'waiting', on: 'Tom Falk' }
const notAQuestion: Mark = { kind: 'not-a-question' }
const failed = { outcome: 'failed' as const, reason: 'The database could not be opened (ECONNREFUSED)' }

const save = (mark: Mark | null, version = 1): SavedMark => ({ mark, version, changedAt: '2026-11-12T09:00:00.000Z' })
const load = (marks: SavedMarks): MarksOnPage => showSavedMarks({ outcome: 'read', marks })

const nothingMarked = load({})

const sendNext = (page: MarksOnPage): MarkToSend => {
  const next = chooseMarkToSend(page)
  if (next === null) throw new Error('Nothing to send')
  return next
}
const sendAndGet = (page: MarksOnPage, answer: Parameters<typeof adoptAnswer>[2]): MarksOnPage =>
  adoptAnswer(page, sendNext(page), answer)

describe('the saved marks', () => {
  test('are shown, except for questions that were put back', () => {
    const page = load({ a: save(answered), b: save(null, 2) })
    expect(page.marks).toEqual({ a: answered })
    expect(chooseMarkToSend(page)).toBeNull()
  })

  test('that cannot be read leave every question open, and the page knows why', () => {
    expect(showSavedMarks(failed)).toEqual({ ...nothingMarked, marksProblem: failed.reason })
  })
})

test('a choice that failed is only sent again when the person wants it', () => {
  const page = sendAndGet(changeMarkOnPage(nothingMarked, 'a', answered), failed)
  expect(chooseMarkToSend(page)).toBeNull()
  expect(chooseMarkToSend(sendFailedSavesAgain(page))).toMatchObject({ itemId: 'a', mark: answered })
})

describe('a change', () => {
  test('is on the screen at once and is sent with the version the page saw', () => {
    const page = changeMarkOnPage(load({ a: save(answered, 3) }), 'a', waiting)
    expect(page.marks).toEqual({ a: waiting })
    expect(chooseMarkToSend(page)).toEqual({ itemId: 'a', mark: waiting, seenVersion: 3 })
  })

  test('is sent once, and the next one has the new version', () => {
    const saved = sendAndGet(changeMarkOnPage(nothingMarked, 'a', answered), {
      outcome: 'saved',
      saved: save(answered),
    })
    expect(chooseMarkToSend(saved)).toBeNull()
    expect(chooseMarkToSend(changeMarkOnPage(saved, 'a', null))).toEqual({ itemId: 'a', mark: null, seenVersion: 1 })
  })

  test('that is undone while it is being saved is taken back afterwards', () => {
    const page = changeMarkOnPage(nothingMarked, 'a', answered)
    const undone = changeMarkOnPage(page, 'a', null)
    const saved = adoptAnswer(undone, sendNext(page), { outcome: 'saved', saved: save(answered) })
    expect(saved.marks).toEqual({})
    expect(chooseMarkToSend(saved)).toEqual({ itemId: 'a', mark: null, seenVersion: 1 })
  })
})

describe('a change that could not be saved', () => {
  const page = sendAndGet(changeMarkOnPage(nothingMarked, 'a', answered), failed)

  test('stays on the screen, and the page knows why', () => {
    expect(page.marks).toEqual({ a: answered })
    expect(page.failedSave).toEqual({ itemIds: ['a'], reason: failed.reason })
    expect(chooseMarkToSend(page)).toBeNull()
  })

  test('does not stop other changes, and is sent again together with the next one', () => {
    const next = changeMarkOnPage(page, 'b', waiting)
    expect(chooseMarkToSend(next)).toMatchObject({ itemId: 'a' })
    const failedAgain = sendAndGet(next, failed)
    expect(chooseMarkToSend(failedAgain)).toMatchObject({ itemId: 'b' })
    const onlyOneSaved = sendAndGet(failedAgain, { outcome: 'saved', saved: save(waiting) })
    expect(onlyOneSaved.failedSave).toEqual({ itemIds: ['a'], reason: failed.reason })
  })

  test('is sent again when the server answers again', () => {
    const reached = adoptLoadedMarks(page, { outcome: 'read', marks: {} })
    expect(reached.failedSave).toBeNull()
    expect(chooseMarkToSend(reached)).toMatchObject({ itemId: 'a' })
  })
})

describe('a change that was saved although its answer was lost', () => {
  const page = sendAndGet(changeMarkOnPage(nothingMarked, 'a', answered), failed)
  const ownSave = { outcome: 'conflict' as const, saved: save(answered) }

  test('can still be undone, also when the saved marks are loaded first', () => {
    const undone = changeMarkOnPage(page, 'a', null)
    const loaded = adoptLoadedMarks(undone, { outcome: 'read', marks: { a: save(answered) } })
    expect(loaded.marks).toEqual({})
    const recognized = sendAndGet(loaded, ownSave)
    expect(recognized).toMatchObject({ marks: {}, conflicts: [] })
    expect(chooseMarkToSend(recognized)).toEqual({ itemId: 'a', mark: null, seenVersion: 1 })
    const saved = sendAndGet(recognized, { outcome: 'saved', saved: save(null, 2) })
    expect(chooseMarkToSend(saved)).toBeNull()
  })

  test('is not mistaken for the mark of somebody else when the person chooses again', () => {
    const recognized = sendAndGet(changeMarkOnPage(page, 'a', waiting), ownSave)
    expect(recognized).toMatchObject({ marks: { a: waiting }, conflicts: [] })
    expect(chooseMarkToSend(recognized)).toEqual({ itemId: 'a', mark: waiting, seenVersion: 1 })
  })

  test('is recognized after several lost answers, whichever change was saved', () => {
    const lostTwice = sendAndGet(changeMarkOnPage(page, 'a', waiting), failed)
    const chosenAgain = changeMarkOnPage(lostTwice, 'a', notAQuestion)
    for (const mark of [answered, waiting])
      expect(sendAndGet(chosenAgain, { outcome: 'conflict', saved: save(mark) })).toMatchObject({
        marks: { a: notAQuestion },
        conflicts: [],
      })
  })

  test.each([save(notAQuestion), save(answered, 2)])('does not hide what somebody else did: %o', (saved) => {
    const late = sendAndGet(changeMarkOnPage(page, 'a', waiting), { outcome: 'conflict', saved })
    expect(late).toMatchObject({ marks: { a: saved.mark }, conflicts: [{ itemId: 'a', mine: waiting }] })
    expect(chooseMarkToSend(late)).toBeNull()
  })

  test('does not ask a person who has undone it when somebody else was first', () => {
    const late = sendAndGet(changeMarkOnPage(page, 'a', null), { outcome: 'conflict', saved: save(waiting) })
    expect(late).toMatchObject({ marks: { a: waiting }, conflicts: [] })
    expect(chooseMarkToSend(late)).toBeNull()
  })
})

describe('a change that the server refused', () => {
  const refusal = { outcome: 'refused' as const, reason: 'This question is not in the list of the server any more' }
  const page = sendAndGet(changeMarkOnPage(nothingMarked, 'a', answered), refusal)

  test('stays on the screen, and the page knows why', () => {
    expect(page).toMatchObject({ marks: { a: answered }, failedSave: { itemIds: ['a'], reason: refusal.reason } })
    expect(chooseMarkToSend(page)).toBeNull()
  })

  test('is certainly not saved, so an undo has nothing to send', () => {
    const undone = changeMarkOnPage(page, 'a', null)
    expect(hasUnsavedChange(undone, ['a'])).toBe(false)
    expect(chooseMarkToSend(undone)).toBeNull()
  })

  test('is never mistaken for the same mark of somebody else', () => {
    const late = sendAndGet(changeMarkOnPage(page, 'a', waiting), { outcome: 'conflict', saved: save(answered) })
    expect(late.conflicts).toEqual([{ itemId: 'a', mine: waiting }])
  })

  test('does not make the page forget an earlier change whose answer was lost', () => {
    const lost = sendAndGet(changeMarkOnPage(nothingMarked, 'a', answered), failed)
    const refused = sendAndGet(changeMarkOnPage(lost, 'a', waiting), refusal)
    const recognized = sendAndGet(changeMarkOnPage(refused, 'a', waiting), {
      outcome: 'conflict',
      saved: save(answered),
    })
    expect(recognized.conflicts).toEqual([])
  })
})

describe('when somebody else was first', () => {
  const theirs = save(waiting, 1)
  const page = sendAndGet(changeMarkOnPage(nothingMarked, 'a', answered), { outcome: 'conflict', saved: theirs })

  test('their mark is shown and the person must choose', () => {
    expect(page).toMatchObject({ marks: { a: waiting }, conflicts: [{ itemId: 'a', mine: answered }] })
    expect(chooseMarkToSend(page)).toBeNull()
  })

  test('keeping theirs sends nothing', () => {
    const kept = keepTheirs(page)
    expect(kept).toMatchObject({ marks: { a: waiting }, conflicts: [] })
    expect(chooseMarkToSend(kept)).toBeNull()
  })

  test('using mine replaces the mark that the person has now seen', () => {
    const replaced = replaceTheirs(page)
    expect(replaced).toMatchObject({ marks: { a: answered }, conflicts: [] })
    expect(chooseMarkToSend(replaced)).toEqual({ itemId: 'a', mark: answered, seenVersion: 1 })
  })

  test('marking the question again is also a choice', () => {
    expect(changeMarkOnPage(page, 'a', notAQuestion).conflicts).toEqual([])
    expect(changeMarkOnPage(page, 'b', notAQuestion).conflicts).toHaveLength(1)
  })

  test('there is nothing to choose any more when they changed it to the same mark', () => {
    const loaded = adoptLoadedMarks(page, { outcome: 'read', marks: { a: save(answered, 2) } })
    expect(loaded).toMatchObject({ marks: { a: answered }, conflicts: [] })
    const changedAgain = adoptLoadedMarks(page, { outcome: 'read', marks: { a: save(notAQuestion, 2) } })
    expect(changedAgain).toMatchObject({ marks: { a: notAQuestion }, conflicts: [{ itemId: 'a', mine: answered }] })
  })

  test('nobody is asked when both chose the same', () => {
    const same = sendAndGet(changeMarkOnPage(nothingMarked, 'a', waiting), { outcome: 'conflict', saved: theirs })
    expect(same).toMatchObject({ marks: { a: waiting }, conflicts: [] })
  })

  test('nobody is asked when the person has undone the change in the meantime', () => {
    const changed = changeMarkOnPage(nothingMarked, 'a', answered)
    const undone = changeMarkOnPage(changed, 'a', null)
    const adopted = adoptAnswer(undone, sendNext(changed), { outcome: 'conflict', saved: theirs })
    expect(adopted).toMatchObject({ marks: { a: waiting }, conflicts: [] })
  })
})

describe('marks loaded again', () => {
  test('show what others did in the meantime', () => {
    const page = load({ a: save(answered), b: save(answered) })
    const loaded = { outcome: 'read' as const, marks: { a: save(null, 2), b: save(answered), c: save(waiting) } }
    expect(adoptLoadedMarks(page, loaded).marks).toEqual({ b: answered, c: waiting })
  })

  test('that are the same change nothing', () => {
    const page = load({ a: save(answered) })
    expect(adoptLoadedMarks(page, { outcome: 'read', marks: { a: save(answered) } })).toBe(page)
  })

  test('never replace a change that is not saved yet, so its conflict is still noticed', () => {
    const page = changeMarkOnPage(nothingMarked, 'a', answered)
    const loaded = adoptLoadedMarks(page, { outcome: 'read', marks: { a: save(waiting) } })
    expect(loaded.marks).toEqual({ a: answered })
    expect(chooseMarkToSend(loaded)).toMatchObject({ seenVersion: 0 })
  })

  test('that cannot be read change nothing on the screen', () => {
    const page = load({ a: save(answered) })
    const unread = adoptLoadedMarks(page, failed)
    expect(unread).toEqual({ ...page, marksProblem: failed.reason })
    expect(adoptLoadedMarks(unread, { outcome: 'read', marks: {} }).marksProblem).toBeNull()
  })
})

describe('marks that an older page kept in the browser', () => {
  const listed = ['a', 'b', 'c']
  const inBrowser = { a: answered, b: answered, c: answered, other: waiting }
  const page = addBrowserMarks(load({ b: save(answered), c: save(waiting) }), inBrowser, listed)

  test('are shown and sent, and the person chooses when somebody else was first', () => {
    expect(page.marks).toEqual({ a: answered, b: answered, c: waiting })
    expect(page.conflicts).toEqual([{ itemId: 'c', mine: answered }])
    expect(chooseMarkToSend(page)).toEqual({ itemId: 'a', mark: answered, seenVersion: 0 })
  })

  test('of questions that are not in this list are not sent, because they belong to other emails', () => {
    expect(page.marks).not.toHaveProperty('other')
    expect(dropSentBrowserMarks(inBrowser, page, listed)).toHaveProperty('other')
  })

  test('leave the browser when the person put the question back, also when nothing could be saved', () => {
    const undone = sendAndGet(changeMarkOnPage(sendAndGet(page, failed), 'a', null), failed)
    expect(chooseMarkToSend(adoptLoadedMarks(undone, { outcome: 'read', marks: {} }))).toMatchObject({ mark: null })
    expect(dropSentBrowserMarks(inBrowser, undone, listed)).not.toHaveProperty('a')
  })

  test('stay in the browser until the server has them', () => {
    expect(dropSentBrowserMarks(inBrowser, page, listed)).toEqual({ a: answered, c: answered, other: waiting })
    const refused = sendAndGet(page, failed)
    expect(dropSentBrowserMarks(inBrowser, refused, listed)).toHaveProperty('a')
    const saved = sendAndGet(page, { outcome: 'saved', saved: save(answered) })
    expect(dropSentBrowserMarks(inBrowser, saved, listed)).toEqual({ c: answered, other: waiting })
    expect(dropSentBrowserMarks(inBrowser, keepTheirs(saved), listed)).toEqual({ other: waiting })
  })
})

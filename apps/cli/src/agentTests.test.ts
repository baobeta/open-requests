import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vite-plus/test'
import { AGENT_PROMPT } from '@open-requests/core/agentPrompt'
import { scoreAgent, type AgentAnswer } from '@open-requests/core/agentScore'
import { checkDraft, draftSchema, findPersonWhoAsked, findWishBehind } from '@open-requests/core/draft'
import { ownWordsOf } from '@open-requests/core/ownWords'
import { findDraftContext } from '@open-requests/core/requestTools'
import { containsWords } from '@open-requests/core/words'
import { AGENT_TESTS, readTestOfParts } from './agentTests.ts'

const LONGEST_TEST_IN_MILLISECONDS = 30_000

const known = await AGENT_TESTS.known!()
const checked = await AGENT_TESTS.checked!()

test('there are three sets of requests', () => {
  expect(Object.keys(AGENT_TESTS)).toEqual(['known', 'checked', 'unseen'])
  expect([known.cases.length, checked.cases.length]).toEqual([25, 24])
})

test('a set whose files are missing says which file is missing', async () => {
  await expect(readTestOfParts('unseen', ['no-such-part'])).rejects.toThrow(
    'The set unseen needs the file unseen/material-no-such-part.json, which does not exist',
  )
})

describe('the requests whose answer goes to somebody else', () => {
  const casesWithOtherReceiver = checked.cases.filter(({ answerTo }) => answerTo !== null)

  test('are these three', () => {
    expect(casesWithOtherReceiver.map(({ requestId, answerTo }) => [requestId.split('-')[0], answerTo])).toEqual([
      ['u09', 'n.weber@notariat-kranz.example'],
      ['u10', 'v.holt@kestrel-bank.example'],
      ['v09', 'pau.estrany@quiroga-notary.example'],
    ])
    expect(known.cases.filter(({ answerTo }) => answerTo !== null)).toEqual([])
  })

  test.each(casesWithOtherReceiver)(
    '$requestId: the person who asked names this receiver',
    ({ requestId, answerTo }) => {
      const context = findDraftContext(checked, requestId)
      const asker = findPersonWhoAsked(context.request!, context.thread)!
      const { id, body } = context.thread!.emails.find((email) => email.id === context.request!.emailId)!
      const message = { to: answerTo!, copyTo: asker.address, text: '' }
      expect(findWishBehind(message, [{ sourceId: id, quote: ownWordsOf(body) }], context)).not.toBeNull()
    },
  )
})

test('the instructions name no project, person or number of the checked requests', () => {
  const people = checked.threads.flatMap(({ emails }) => emails.flatMap(({ from, to, cc }) => [from, ...to, ...cc]))
  const names = [
    ...checked.items.map(({ project }) => project),
    ...[...people, ...checked.contacts].map(({ name }) => name),
  ]
  const facts = checked.cases.flatMap(({ mustMention }) => mustMention.flat())
  expect([...names, ...facts].filter((words) => containsWords(AGENT_PROMPT, words))).toEqual([])
})

type SavedRuns = { runs: { answers: AgentAnswer[] }[] }

const readSavedAnswer = ({ requestId, result }: AgentAnswer): AgentAnswer => ({
  requestId,
  result: result.outcome === 'saved' ? { ...result, draft: draftSchema.parse(result.draft) } : result,
})

const readSavedRuns = (file: string): AgentAnswer[][] =>
  (JSON.parse(readFileSync(`results/${file}`, 'utf8')) as SavedRuns).runs.map(({ answers }) =>
    answers.map(readSavedAnswer),
  )

test.each(readdirSync('results').filter((file) => file.includes('-agent-')))(
  'the saved result %s can still be read',
  (file) => {
    expect(readSavedRuns(file).flat().length).toBeGreaterThan(0)
  },
)

const findLanguageRefusals = ({ requestId, result }: AgentAnswer): string[] => {
  if (result.outcome !== 'saved') return []
  const material = known.items.some(({ id }) => id === requestId) ? known : checked
  const answer = checkDraft(result.draft, findDraftContext(material, requestId))
  return answer.outcome === 'refused' ? answer.reasons.filter((reason) => reason.includes('is written in')) : []
}

test(
  'of all saved drafts, only the two English answers to a Dutch writer have the wrong language',
  { timeout: LONGEST_TEST_IN_MILLISECONDS },
  () => {
    const answers = readdirSync('results')
      .filter((file) => file.includes('-agent-'))
      .flatMap((file) =>
        readSavedRuns(file)
          .flat()
          .map((answer) => ({ file, answer })),
      )
    const refusals = answers.flatMap(({ file, answer }) =>
      findLanguageRefusals(answer).map((reason) => [file.slice(0, 'YYYY-MM-DDTHH-MM-SS'.length), reason]),
    )
    const reason =
      'Message 2 is written in English, but a.tersteeg@delmerland-water.example wrote their last email in this thread in Dutch. Write this message in Dutch'
    expect(refusals).toEqual([
      ['2026-12-28T03-12-56', reason],
      ['2026-12-28T04-51-51', reason],
    ])
  },
)

test.each([
  '2026-12-28T03-12-46-agent-unseen-claude-haiku-5-5.json',
  '2026-12-28T03-12-47-agent-unseen-claude-haiku-5-5.json',
  '2026-12-28T03-12-56-agent-unseen-claude-haiku-5-5.json',
])('the score of %s now shows the three answers that went to the wrong person', (file) => {
  const scores = readSavedRuns(file).map((answers) => scoreAgent(checked.cases, answers, checked))
  expect(scores.map(({ wrongReceivers }) => wrongReceivers.map(({ requestId }) => requestId.split('-')[0]))).toEqual([
    ['u09', 'u10', 'v09'],
  ])
})

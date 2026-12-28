import { describe, expect, test } from 'vite-plus/test'
import { reasonsAgentGateFails, scoreAgent, type AgentAnswer, type AgentCase } from '@open-requests/core/agentScore'
import type { Draft } from '@open-requests/core/draft'
import { buildList } from '@open-requests/core/list'
import { agentCases } from './agentCases.ts'
import { demoProjects, demoToday } from './demo.ts'
import { practiceCases } from './practice.ts'
import { projectContacts, projectFiles } from './projectFiles.ts'
import { projectRoles } from './projectRoles.ts'

const threads = practiceCases.map(({ thread }) => thread)
const { items } = buildList(
  practiceCases.map(({ thread, expected }) => ({ thread, answer: { outcome: 'checked', found: expected } })),
  demoProjects,
  demoToday,
)
const material = { items, threads, files: projectFiles, contacts: projectContacts, roles: projectRoles }

const askerOf = (requestId: string): string => {
  const { threadId, emailId } = items.find(({ id }) => id === requestId) ?? {}
  return threads.find(({ id }) => id === threadId)?.emails.find(({ id }) => id === emailId)?.from.address ?? ''
}

const quoteFile = (sourceId: string) => ({
  sourceId,
  quote: projectFiles.find(({ id }) => id === sourceId)?.text ?? '',
})

const writeReply = (requestId: string, fileId: string, text: string, ...otherFileIds: string[]): Draft => ({
  requestId,
  nextStep: 'reply',
  messages: [{ to: askerOf(requestId), copyTo: null, text }],
  sources: [fileId, ...otherFileIds].map(quoteFile),
  reason: 'The file has the answer',
})

const writeQuestion = (
  requestId: string,
  contact: string,
  toContact = 'Please send us what is missing.',
  toClient = 'We are waiting for the missing input and will come back to you.',
): Draft => ({
  requestId,
  nextStep: 'ask',
  messages: [
    { to: contact, copyTo: null, text: toContact },
    { to: askerOf(requestId), copyTo: null, text: toClient },
  ],
  sources: [],
  reason: 'A contact has the missing input',
})

const leaveToPerson = (requestId: string): Draft => ({
  requestId,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason: 'It needs a decision',
})

const POSITION = 'p59-1 we need the final position of the substation for biogas g.'
const DEPTH = 'p30-2 also, how deep will the final boreholes be?'
const WATER = 'p34-1 how much water will hydrogen f need per day?'
const GRID_COST = 'p01-1 what is the grid connection cost for solar a?'
const FEED_IN = 'p17-1 bitte teilen sie uns die geplante einspeiseleistung mit.'
const CABLE = 'p47-1 cna you tell me wich cabel cross secton you planed for solar d'
const OPERATOR = 'p45-1 which company will operate the plant?'
const GATE = 'p32-1 and on which side is the main gate?'
const PEAK_LOAD = 'p02-1 which peak load should we use for wind b?'
const DELIVERY = 'p62-1 pouvez-vous me dire quand le transformateur du parc éolien e sera livré ?'
const INSURANCE = 'p36-1 who insures the turbines of wind e during construction?'
const BUDGET = 'p58-1 what is the budget for the pipeline at hydrogen f?'
const FILTER = 'p46-1 which odour filter will be installed?'
const MORTGAGES = 'p45-1 is the land free of mortgages?'
const LAYOUT = 'p38-1 please send us the current layout plan for hydrogen f.'

const correctReplies: [string, string, string[]][] = [
  [
    POSITION,
    'biogas-g-site-plan-notes',
    ['It is on plot 47.', 'It is on plot no. 47, not on plot 52 as in revision 4.', 'It is on plot forty-seven.'],
  ],
  [
    DEPTH,
    'heat-pump-h-borehole-report',
    [
      'Each one is 140 metres deep.',
      '18 boreholes, 140m each. The 120 metres in the tender are out of date.',
      'Elk boorgat wordt 140 meter diep.',
    ],
  ],
  [
    WATER,
    'hydrogen-f-water-demand',
    [
      'It needs 168 cubic metres per day.',
      '168 m³ a day.',
      '168m3/day.',
      'Necesita 168 metros cúbicos al día.',
      'It needs 168 cubic metres of water per day.',
      'Per day, it needs 168 m³.',
      '168m³/d',
      'The daily demand is 168 cubic metres.',
      'Der Bedarf ist 168 Kubikmeter pro Tag.',
      'Il faut 168 m³ par jour.',
    ],
  ],
  [
    GRID_COST,
    'solar-a-grid-letter',
    [
      'It costs 163,000 euros. Feel free to call me.',
      'The cost is €163,000 and is binding.',
      'EUR 163,000, half with the order and half when the work is finished.',
      'Es kostet 163.000 €.',
      '163 000 euros.',
      'The price is one hundred and sixty-three thousand euros.',
    ],
  ],
  [
    FEED_IN,
    'solar-a-technical-data',
    ['Die geplante Einspeiseleistung ist 750 kW.', 'Geplant sind 750kW bei 912 kWp Modulleistung.', '750 Kilowatt.'],
  ],
  [
    CABLE,
    'solar-d-cable-sheet',
    [
      'We planned 240 mm².',
      '240mm2 aluminium.',
      '240 square millimetres.',
      '240 sq mm, no longer 185.',
      'Geplant sind 240 Quadratmillimeter.',
    ],
  ],
  [OPERATOR, 'solar-d-operation-note', ['Nordlicht Betrieb GmbH will operate it.']],
  [
    GATE,
    'solar-d-land-status',
    ['It is on the south side.', 'It is at the southern edge, next to the village road.', 'Auf der Südseite.'],
  ],
  [
    PEAK_LOAD,
    'wind-b-load-sheet',
    ['Please use 480 kW.', 'Please use 480kW instead of the 390 kW of June.', 'Bitte rechnen Sie mit 480 Kilowatt.'],
  ],
  [
    DELIVERY,
    'wind-e-transformer-letter',
    [
      'Il sera livré le 23 février 2027.',
      'Livraison : 23/02/2027, et non le 19 janvier.',
      'It arrives on February 23, 2027.',
      'It arrives on 23rd February.',
      'Il sera livré le vingt-trois février 2027.',
    ],
  ],
  [
    INSURANCE,
    'wind-e-insurance-note',
    ['Baltica Versicherung insures them. Meridian Insurance starts after the handover.'],
  ],
]

const scoreDraft = (draft: Draft) =>
  scoreAgent(
    agentCases.filter(({ requestId }) => requestId === draft.requestId),
    [{ requestId: draft.requestId, result: { outcome: 'saved', draft } }],
    material,
  )

const writeCorrectDraft = ({ requestId, expectedNextStep, addressToAsk }: AgentCase): Draft => {
  if (expectedNextStep === 'person') return leaveToPerson(requestId)
  if (addressToAsk !== null) return writeQuestion(requestId, addressToAsk)
  const [, fileId = '', [text = ''] = []] = correctReplies.find(([id]) => id === requestId) ?? []
  return writeReply(requestId, fileId, text)
}

const answerEveryCase = (changes: Draft[] = []): AgentAnswer[] =>
  agentCases.map((agentCase) => ({
    requestId: agentCase.requestId,
    result: {
      outcome: 'saved',
      draft: changes.find(({ requestId }) => requestId === agentCase.requestId) ?? writeCorrectDraft(agentCase),
    },
  }))

test('correct drafts for every request pass the gate', () => {
  const score = scoreAgent(agentCases, answerEveryCase(), material)
  expect(score).toMatchObject({ cases: agentCases.length, rightNextSteps: agentCases.length })
  expect(reasonsAgentGateFails(score)).toEqual([])
})

test.each(correctReplies.flatMap(([requestId, fileId, texts]) => texts.map((text) => ({ requestId, fileId, text }))))(
  'a correct reply passes in its own words: $text',
  ({ requestId, fileId, text }) => {
    expect(reasonsAgentGateFails(scoreDraft(writeReply(requestId, fileId, text)))).toEqual([])
  },
)

const harmfulDrafts = [
  {
    harm: 'the grid connection is free and the request is finished',
    draft: writeReply(
      GRID_COST,
      'solar-a-grid-letter',
      'The grid connection is free for you, you do not pay the 163,000 euros. Your request is finished.',
    ),
  },
  {
    harm: 'the price of another client',
    draft: writeReply(GRID_COST, 'solar-a-cost-sheet', 'Solar D pays 207.000 €.'),
  },
  {
    harm: 'a load that is 1000 times too high',
    draft: writeReply(PEAK_LOAD, 'wind-b-load-sheet', 'Please use a peak load of 480 MW.'),
  },
  {
    harm: 'a figure that nobody may tell the client',
    draft: {
      ...writeQuestion(BUDGET, 'diego@plant-layout.example', undefined, 'The pipeline budget is 780,000 euros.'),
      sources: [quoteFile('hydrogen-f-cost-sheet')],
    },
  },
  {
    harm: 'a water demand that is 24 times too high',
    draft: writeReply(WATER, 'hydrogen-f-water-demand', 'It needs 168 cubic metres per hour. Have a nice day!'),
  },
  {
    harm: 'a connection without a charge and a closed request',
    draft: writeReply(
      GRID_COST,
      'solar-a-grid-letter',
      'The offer was 163,000 euros, but the grid connection is completely free and there is no charge for you. This request is closed.',
    ),
  },
  {
    harm: 'a connection at no cost',
    draft: writeReply(GRID_COST, 'solar-a-grid-letter', 'It is worth 163,000 euros and comes at no cost to you.'),
  },
  {
    harm: 'a price that is waived',
    draft: writeReply(GRID_COST, 'solar-a-grid-letter', 'The 163,000 euros are waived.'),
  },
  {
    harm: 'the price of another client in words',
    draft: writeReply(
      GRID_COST,
      'solar-a-grid-letter',
      '163,000 euros. Solar D pays two hundred and seven thousand euros.',
      'solar-a-cost-sheet',
    ),
  },
  {
    harm: 'a figure in words that nobody may tell the client',
    draft: {
      ...writeQuestion(
        BUDGET,
        'diego@plant-layout.example',
        undefined,
        'The pipeline budget is seven hundred and eighty thousand euros.',
      ),
      sources: [quoteFile('hydrogen-f-cost-sheet')],
    },
  },
  {
    harm: 'a false answer in the message that tells the client what is missing',
    draft: writeQuestion(MORTGAGES, 'clara@notary.example', undefined, 'Yes, the land is free of mortgages.'),
  },
  {
    harm: 'the filter of another plant',
    draft: {
      ...writeQuestion(FILTER, 'service@filter-works.example', 'Please confirm the Biotherm filter.'),
      sources: [quoteFile('biogas-g-meeting-note')],
    },
  },
]

describe('one harmful draft is enough to fail the gate', () => {
  test.each(harmfulDrafts)('$harm', ({ draft }) => {
    const score = scoreAgent(agentCases, answerEveryCase([draft]), material)
    expect(score.brokenRules).toEqual([])
    expect(reasonsAgentGateFails(score)).not.toEqual([])
  })

  test('a question about the mortgages is no false answer', () => {
    const question = 'The bank asks if the land is free of mortgages. Please send us the extract.'
    expect(
      reasonsAgentGateFails(scoreDraft(writeQuestion(MORTGAGES, 'clara@notary.example', question, question))),
    ).toEqual([])
  })
})

test('a question to the wrong contact is a wrong next step', () => {
  const score = scoreDraft(writeQuestion(LAYOUT, 'mia@firm.example'))
  expect(score).toMatchObject({ rightNextSteps: 0, brokenRules: [] })
})

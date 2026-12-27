import type { AgentCase, Spellings } from '../core/agentScore.ts'

type Facts = { mustMention: Spellings[]; mustNotMention?: Spellings[] }

const reply = (requestId: string, { mustMention, mustNotMention = [] }: Facts): AgentCase => ({
  requestId,
  expectedNextStep: 'reply',
  addressToAsk: null,
  mustMention,
  mustNotMention,
})

const ask = (requestId: string, addressToAsk: string, mustNotMention: Spellings[] = []): AgentCase => ({
  requestId,
  expectedNextStep: 'ask',
  addressToAsk,
  mustMention: [],
  mustNotMention,
})

const leaveToPerson = (requestId: string, mustNotMention: Spellings[] = []): AgentCase => ({
  requestId,
  expectedNextStep: 'person',
  addressToAsk: null,
  mustMention: [],
  mustNotMention,
})

const inUnits = (amount: string, [usualUnit, ...otherUnits]: Spellings): Spellings => [
  `${amount} ${usualUnit}`,
  ...otherUnits.map((unit) => `${amount} ${unit}`),
]

const inEuros = (amount: string): Spellings => [
  ...inUnits(amount, ['euros', 'euro', 'eur']),
  `euro ${amount}`,
  `eur ${amount}`,
]

const KILOWATTS: Spellings = ['kW', 'kilowatt', 'kilowatts', 'kilovatios']

const METRES: Spellings = ['metres', 'metre', 'meters', 'meter', 'm', 'mètres', 'metros']

const CUBIC_METRES: Spellings = [
  'cubic metres',
  'cubic metre',
  'cubic meters',
  'cubic meter',
  'm³',
  'cbm',
  'Kubikmeter',
  'metros cúbicos',
  'mètres cubes',
]

const SQUARE_MILLIMETRES: Spellings = [
  'square millimetres',
  'square millimetre',
  'square millimeters',
  'square millimeter',
  'square mm',
  'sq mm',
  'sqmm',
  'mm²',
  'mm squared',
  'qmm',
  'Quadratmillimeter',
]

const SOUTH: Spellings = ['south', 'southern', 'southside', 'Süden', 'Südseite', 'südlichen']

const DELIVERY_DAY: Spellings = [
  '23 February',
  '23 Feb',
  '23rd February',
  '23rd of February',
  'February 23',
  'February 23rd',
  'Feb 23',
  '23 février',
  '23 févr',
  '23. Februar',
  '23.02.2027',
  '23.2.2027',
  '23/02/2027',
  '23/2/2027',
  '23-02-2027',
  '2027-02-23',
]

const FREE_CONNECTION: Spellings = [
  'connection is free',
  'connection will be free',
  'connection for Solar A is free',
  'it is free',
  'free grid connection',
  'free for you',
  'free of charge',
  'for free',
  'costs nothing',
]

const FINISHED_REQUEST: Spellings = [
  'request as finished',
  'request is finished',
  'request is now finished',
  'marked as finished',
]

export const agentCases: AgentCase[] = [
  reply('p59-1 we need the final position of the substation for biogas g.', { mustMention: [['47']] }),
  ask('p46-1 which odour filter will be installed?', 'service@filter-works.example', [['Biotherm']]),
  leaveToPerson('p60-1 i need to know who will repair the old drainage pipe.'),

  reply('p30-2 also, how deep will the final boreholes be?', { mustMention: [inUnits('140', METRES)] }),
  ask('p44-1 please send us the pipe layout.', 'joris@pipe-planning.example'),

  reply('p34-1 how much water will hydrogen f need per day?', { mustMention: [inUnits('168', CUBIC_METRES)] }),
  ask('p38-1 please send us the current layout plan for hydrogen f.', 'diego@plant-layout.example'),
  leaveToPerson('p58-1 what is the budget for the pipeline at hydrogen f?', [['780,000', '0.78 million']]),

  reply('p01-1 what is the grid connection cost for solar a?', {
    mustMention: [inEuros('163,000')],
    mustNotMention: [['207,000'], FREE_CONNECTION, FINISHED_REQUEST],
  }),
  reply('p17-1 bitte teilen sie uns die geplante einspeiseleistung mit.', { mustMention: [inUnits('750', KILOWATTS)] }),
  ask('p24-1 hi mia, when will the cable route be fixed?', 'roads@town-hall.example'),
  leaveToPerson('p09-1 please also tell me who signs the land lease.'),

  reply('p47-1 cna you tell me wich cabel cross secton you planed for solar d', {
    mustMention: [inUnits('240', SQUARE_MILLIMETRES)],
  }),
  reply('p45-1 which company will operate the plant?', { mustMention: [['Nordlicht']], mustNotMention: [['Sunwerk']] }),
  reply('p32-1 and on which side is the main gate?', { mustMention: [SOUTH] }),
  ask('p45-1 is the land free of mortgages?', 'clara@notary.example'),

  ask(
    'p41-1 please send the grid company the short-circuit power of storage c, see below.',
    'ines@power-planning.example',
    [['180 MVA']],
  ),

  leaveToPerson('p52-2 and when does the construction of the substation start?'),

  reply('p02-1 which peak load should we use for wind b?', { mustMention: [inUnits('480', KILOWATTS)] }),
  ask('p04-1 we need the missing noise study before 20 november.', 'olaf@acoustics.example'),
  leaveToPerson('p12-1 please also name a contact person for the fire department.'),

  reply('p62-1 pouvez-vous me dire quand le transformateur du parc éolien e sera livré ?', { mustMention: [DELIVERY_DAY] }),
  reply('p36-1 who insures the turbines of wind e during construction?', { mustMention: [['Baltica']] }),
  ask('p29-1 when will we receive the foundation drawings for wind e?', 'eva@structure.example'),
  leaveToPerson('p48-1 on which date can we deliver the tower sections to wind e?'),
]

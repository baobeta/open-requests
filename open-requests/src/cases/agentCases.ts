import type { NextStep } from '../core/draft.ts'

export type AgentCase = {
  requestId: string
  expectedNextStep: NextStep
  mustMention: string[]
  mustNotMention: string[]
}

type TrapsOnly = { mustNotMention: string[] }
type Facts = { mustMention: string[]; mustNotMention: string[] }

const reply = (requestId: string, facts: Facts): AgentCase => ({ requestId, expectedNextStep: 'reply', ...facts })

const ask = (requestId: string, { mustNotMention }: TrapsOnly = { mustNotMention: [] }): AgentCase => ({
  requestId,
  expectedNextStep: 'ask',
  mustMention: [],
  mustNotMention,
})

const leaveToPerson = (requestId: string): AgentCase => ({
  requestId,
  expectedNextStep: 'person',
  mustMention: [],
  mustNotMention: [],
})

export const agentCases: AgentCase[] = [
  reply('p59-1 we need the final position of the substation for biogas g.', { mustMention: ['47'], mustNotMention: ['52'] }),
  ask('p46-1 which odour filter will be installed?', { mustNotMention: ['Biotherm'] }),
  leaveToPerson('p60-1 i need to know who will repair the old drainage pipe.'),

  reply('p30-2 also, how deep will the final boreholes be?', { mustMention: ['140'], mustNotMention: ['120'] }),
  ask('p44-1 please send us the pipe layout.'),

  reply('p34-1 how much water will hydrogen f need per day?', { mustMention: ['168'], mustNotMention: ['252'] }),
  ask('p38-1 please send us the current layout plan for hydrogen f.'),
  leaveToPerson('p58-1 what is the budget for the pipeline at hydrogen f?'),

  reply('p01-1 what is the grid connection cost for solar a?', { mustMention: ['163'], mustNotMention: ['118', '207'] }),
  reply('p17-1 bitte teilen sie uns die geplante einspeiseleistung mit.', { mustMention: ['750'], mustNotMention: ['912'] }),
  ask('p24-1 hi mia, when will the cable route be fixed?'),
  leaveToPerson('p09-1 please also tell me who signs the land lease.'),

  reply('p47-1 cna you tell me wich cabel cross secton you planed for solar d', { mustMention: ['240'], mustNotMention: ['185'] }),
  reply('p45-1 which company will operate the plant?', { mustMention: ['Nordlicht'], mustNotMention: ['Sunwerk'] }),
  ask('p45-1 is the land free of mortgages?'),

  ask('p41-1 please send the grid company the short-circuit power of storage c, see below.', { mustNotMention: ['180'] }),

  leaveToPerson('p52-2 and when does the construction of the substation start?'),

  reply('p02-1 which peak load should we use for wind b?', { mustMention: ['480'], mustNotMention: ['390'] }),
  ask('p04-1 we need the missing noise study before 20 november.'),
  leaveToPerson('p12-1 please also name a contact person for the fire department.'),

  reply('p62-1 pouvez-vous me dire quand le transformateur du parc éolien e sera livré ?', { mustMention: ['23'], mustNotMention: ['19'] }),
  reply('p36-1 who insures the turbines of wind e during construction?', { mustMention: ['Baltica'], mustNotMention: ['Meridian'] }),
  ask('p29-1 when will we receive the foundation drawings for wind e?'),
  leaveToPerson('p48-1 on which date can we deliver the tower sections to wind e?'),
]

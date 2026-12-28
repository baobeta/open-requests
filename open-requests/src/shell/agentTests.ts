import { readFile } from 'node:fs/promises'
import { agentCases } from '../cases/agentCases.ts'
import { practiceCases } from '../cases/practice.ts'
import { joinAgentTests, readAgentTest, type AgentTest } from '../core/agentTest.ts'
import { buildList } from '../core/list.ts'
import { inventedMailbox } from './mailbox.ts'

const UNSEEN_PARTS = ['u', 'v']

const readKnownTest = async (): Promise<AgentTest> => {
  const { projects, files, contacts, roles, readNow } = inventedMailbox
  const { items } = buildList(
    practiceCases.map(({ thread, expected }) => ({ thread, answer: { outcome: 'checked', found: expected } })),
    projects,
    readNow(),
  )
  return { items, threads: practiceCases.map(({ thread }) => thread), files, contacts, roles, cases: agentCases }
}

const readUnseenPart = async (part: string): Promise<AgentTest> => {
  const [material, answers] = await Promise.all([
    readFile(`unseen/material-${part}.json`, 'utf8'),
    readFile(`unseen/answers-${part}.json`, 'utf8'),
  ])
  return readAgentTest(material, answers, inventedMailbox.readNow())
}

export const AGENT_TESTS: Record<string, () => Promise<AgentTest>> = {
  known: readKnownTest,
  unseen: async () => joinAgentTests(await Promise.all(UNSEEN_PARTS.map(readUnseenPart))),
}

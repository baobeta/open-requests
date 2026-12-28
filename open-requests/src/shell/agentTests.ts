import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { agentCases } from '@open-requests/cases/agentCases'
import { practiceCases } from '@open-requests/cases/practice'
import { joinAgentTests, readAgentTest, type AgentTest } from '@open-requests/core/agentTest'
import { buildList } from '@open-requests/core/list'
import { inventedMailbox } from '@open-requests/mailbox/mailbox'

const CHECKED_PARTS = ['u', 'v']
const UNSEEN_PARTS = ['w', 'x']

const readKnownTest = async (): Promise<AgentTest> => {
  const { projects, files, contacts, roles, readNow } = inventedMailbox
  const { items } = buildList(
    practiceCases.map(({ thread, expected }) => ({ thread, answer: { outcome: 'checked', found: expected } })),
    projects,
    readNow(),
  )
  return { items, threads: practiceCases.map(({ thread }) => thread), files, contacts, roles, cases: agentCases }
}

const readFileOfSet = async (set: string, path: string): Promise<string> => {
  if (!existsSync(path)) throw new Error(`The set ${set} needs the file ${path}, which does not exist`)
  return readFile(path, 'utf8')
}

export const readTestOfParts = async (set: string, parts: string[]): Promise<AgentTest> => {
  const readPart = async (part: string): Promise<AgentTest> => {
    const material = await readFileOfSet(set, `unseen/material-${part}.json`)
    const answers = await readFileOfSet(set, `unseen/answers-${part}.json`)
    return readAgentTest(material, answers, inventedMailbox.readNow())
  }
  return joinAgentTests(await Promise.all(parts.map(readPart)))
}

export const AGENT_TESTS: Record<string, () => Promise<AgentTest>> = {
  known: readKnownTest,
  checked: () => readTestOfParts('checked', CHECKED_PARTS),
  unseen: () => readTestOfParts('unseen', UNSEEN_PARTS),
}

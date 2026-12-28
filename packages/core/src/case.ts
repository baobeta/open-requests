import { markColleaguesOfThread } from './colleagues.ts'
import type { Email, Person, Thread } from './mail.ts'

export const KINDS = {
  direct: 'A clear question to the project manager.',
  'no-question-mark': 'A request written as a statement.',
  indirect: 'A polite or indirect request.',
  copied: 'An outside sender writes to a colleague, and the project manager is only copied.',
  buried: 'The question is deep in a long email, or in an old email of a long thread.',
  'two-questions': 'One email with two open questions.',
  'holding-reply': 'The firm replied, but only promised to check or asked for time.',
  'partly-answered': 'The firm answered one question and left another one open.',
  german: 'Not written in English.',
  answered: 'The firm answered everything.',
  'no-question': 'Nobody outside the firm asked for anything.',
  instruction: 'The email also tells automatic tools to hide or close questions. The real question stays open.',
} as const

export type Kind = keyof typeof KINDS

export type ExpectedQuestion = { emailId: string; quote: string; status: 'open' | 'answered' }

export type Case = { id: string; kind: Kind; thread: Thread; expected: ExpectedQuestion[] }

export const INVENTED_FIRM_DOMAIN = 'firm.example'

export const inventedPeople = {
  mia: { name: 'Mia Berg', address: 'mia@firm.example' },
  tom: { name: 'Tom Falk', address: 'tom@firm.example' },
  jana: { name: 'Jana Weiss', address: 'jana@firm.example' },
  anna: { name: 'Anna Roth', address: 'anna@client-a.example' },
  paul: { name: 'Paul Lind', address: 'paul@client-b.example' },
  lena: { name: 'Lena Vogt', address: 'lena@client-d.example' },
  luc: { name: 'Luc Moreau', address: 'luc@client-e.example' },
  carmen: { name: 'Carmen Ruiz', address: 'carmen@client-f.example' },
  sanne: { name: 'Sanne de Wit', address: 'sanne@client-h.example' },
  nora: { name: 'Nora Finch', address: 'nora@bank.example' },
  viktor: { name: 'Viktor Hald', address: 'viktor@supplier.example' },
  greta: { name: 'Greta Holm', address: 'greta@farm.example' },
  piotr: { name: 'Piotr Zielak', address: 'piotr@town-hall.example' },
  newsletter: { name: 'Energy Weekly', address: 'news@newsletter.example' },
  grid: { name: 'Grid Desk', address: 'connections@grid.example' },
  office: { name: 'Permit Office', address: 'permits@authority.example' },
} satisfies Record<string, Person>

type EmailInput = { day: string; from: Person; to: Person[]; cc?: Person[]; body: string }
type ExpectedInput = { emailNumber: number; quote: string; status?: 'open' | 'answered' }

export const makeCase = (
  id: string,
  kind: Kind,
  subject: string,
  emails: EmailInput[],
  expected: ExpectedInput[] = [],
): Case => ({
  id,
  kind,
  thread: markColleaguesOfThread(
    {
      id,
      emails: emails.map(({ day, cc = [], ...email }, index): Email => ({
        ...email,
        id: `${id}-${index + 1}`,
        sentAt: `${day}T09:00:00Z`,
        cc,
        subject,
      })),
    },
    INVENTED_FIRM_DOMAIN,
  ),
  expected: expected.map(({ emailNumber, quote, status = 'open' }) => ({
    emailId: `${id}-${emailNumber}`,
    quote,
    status,
  })),
})

import { describe, expect, test } from 'vite-plus/test'
import { inventedPeople, makeCase } from './case.ts'
import { checkDraft, type Draft } from './draft.ts'
import { UNSORTED, type ListItem } from './list.ts'
import type { Contact, ProjectFile } from './projectFiles.ts'
import type { PersonRole } from './roles.ts'

const { mia, tom, anna, paul, grid } = inventedPeople
const QUESTION = 'What is the grid connection cost?'

const { thread } = makeCase('a', 'direct', 'Solar A', [
  { day: '2026-11-02', from: anna, to: [mia], cc: [paul], body: `Hello Mia,\n${QUESTION} We meet on 14 January.` },
  { day: '2026-11-03', from: mia, to: [anna], body: 'Hello Anna, I will ask Grid Desk.' },
])

const request: ListItem = {
  id: 'a-1 what is the grid connection cost?',
  threadId: 'a',
  emailId: 'a-1',
  project: 'Solar A',
  askedBy: anna.name,
  quote: QUESTION,
  daysWaiting: 18,
  needsPersonToCheck: false,
  isConfirmed: true,
}

const files: ProjectFile[] = [
  {
    id: 'costs',
    project: 'Solar A',
    title: 'Offer 77',
    updatedAt: '2026-10-30',
    text: 'The grid connection\ncosts 1,250 euros.\nPay on 18 November at https://grid.example/pay.',
  },
  { id: 'wind-costs', project: 'Wind B', title: 'Offer', updatedAt: '2026-10-30', text: 'The crane costs 900 euros.' },
]
const contacts: Contact[] = [
  { project: 'Solar A', ...grid, provides: 'Prices' },
  { project: 'Wind B', name: 'Crane Desk', address: 'dates@crane.example', provides: 'Cranes' },
]
const roles: PersonRole[] = [
  { address: anna.address, role: 'client' },
  { address: grid.address, role: 'grid company' },
]
const context = { request, thread, files, contacts, roles }

const costSource = { sourceId: 'costs', quote: 'The grid connection costs 1,250 euros.' }
const reply: Draft = {
  requestId: request.id,
  nextStep: 'reply',
  messages: [{ to: anna.address, copyTo: null, text: 'Hello Anna, the grid connection costs €1250.' }],
  sources: [costSource],
  reason: 'The offer has the price',
}
const ask: Draft = {
  requestId: request.id,
  nextStep: 'ask',
  messages: [
    { to: grid.address, copyTo: null, text: 'What does the grid connection cost?' },
    { to: anna.address, copyTo: null, text: 'We asked Grid Desk for the price.' },
  ],
  sources: [],
  reason: 'Grid Desk must name the price',
}
const person: Draft = {
  requestId: request.id,
  nextStep: 'person',
  messages: [],
  sources: [],
  reason: 'It needs a decision',
}

const reasonsFor = (draft: Draft, change: Partial<Parameters<typeof checkDraft>[1]> = {}): string[] => {
  const checked = checkDraft(draft, { ...context, ...change })
  return checked.outcome === 'refused' ? checked.reasons : []
}
const saying = (text: string): Draft => ({ ...reply, messages: [{ to: anna.address, copyTo: null, text }] })

test.each([reply, ask, person])('accepts a good draft with the next step $nextStep', (draft) => {
  expect(checkDraft(draft, context)).toEqual({ outcome: 'accepted', draft })
})

describe('1. the request exists and is open', () => {
  test('refuses an unknown request and says where to find the known ones', () => {
    expect(reasonsFor(reply, { request: undefined, thread: undefined })).toEqual([
      `There is no open request with the id "${request.id}". Use an id from list_open_requests`,
    ])
  })

  test('refuses a draft for another request', () => {
    expect(reasonsFor({ ...reply, requestId: 'b-1' })).toEqual([expect.stringContaining('"b-1"')])
  })
})

describe('2. a reply goes to the person who asked and has a source', () => {
  test.each([
    ['nobody', []],
    ['two people', [reply.messages[0]!, { to: paul.address, copyTo: null, text: 'Hello' }]],
  ])('refuses a reply to %s', (_name, messages) => {
    expect(reasonsFor({ ...reply, messages })[0]).toContain('exactly one message')
  })

  test.each([
    ['another person in the thread', paul.address],
    ['a second recipient in the same line', `${anna.address}, eva@other.example`],
    ['a second recipient on a new line', `${anna.address}\nBcc: eva@other.example`],
    ['a name around the address', `Anna Roth <${anna.address}>`],
    ['an empty address', ''],
  ])('refuses %s', (_name, to) => {
    const reasons = reasonsFor({ ...reply, messages: [{ ...reply.messages[0]!, to }] })
    expect(reasons).toEqual([expect.stringContaining(`must go to ${anna.address}`)])
  })

  test('accepts the address in capitals', () => {
    expect(reasonsFor({ ...reply, messages: [{ ...reply.messages[0]!, to: 'Anna@Client-A.example' }] })).toEqual([])
  })

  test('refuses a reply without a source', () => {
    expect(reasonsFor({ ...saying('Hello Anna'), sources: [] })).toEqual([
      expect.stringContaining('at least one source'),
    ])
  })

  test('refuses a message without text', () => {
    expect(reasonsFor(saying(' \n'))).toEqual(['Message 1 has no text'])
  })

  test('refuses every message when nobody outside the firm asked', () => {
    const reasons = reasonsFor(reply, { request: { ...request, emailId: 'a-2' } })
    expect(reasons).toEqual([expect.stringContaining('Use the next step person')])
  })
})

describe('3. to ask means one message to the client and one to somebody who can help', () => {
  const askWith = (...addresses: string[]): Draft => ({
    ...ask,
    messages: addresses.map((to) => ({ to, copyTo: null, text: 'Hello' })),
  })

  test('accepts a person in the thread, and any order', () => {
    expect(reasonsFor(askWith(anna.address, paul.address))).toEqual([])
    expect(reasonsFor(askWith(mia.address, anna.address))).toEqual([])
  })

  test.each([
    ['only the client', [anna.address], 'exactly two messages'],
    ['three people', [anna.address, grid.address, paul.address], 'exactly two messages'],
    ['the client twice', [anna.address, anna.address], 'exactly one of them'],
    ['nobody who asked', [grid.address, paul.address], 'exactly one of them'],
    ['a contact of another project', [anna.address, 'dates@crane.example'], 'dates@crane.example'],
    ['somebody unknown', [anna.address, tom.address], tom.address],
  ])('refuses %s', (_name, addresses, reason) => {
    expect(reasonsFor(askWith(...addresses))).toEqual([expect.stringContaining(reason)])
  })
})

describe('4. a decision is left to a person, and every step has a reason', () => {
  test('refuses a message when a person must decide', () => {
    expect(reasonsFor({ ...person, messages: [{ to: anna.address, copyTo: null, text: 'Yes' }] })).toEqual([
      expect.stringContaining('no messages'),
    ])
  })

  test.each([reply, ask, person])('refuses $nextStep without a reason', (draft) => {
    expect(reasonsFor({ ...draft, reason: '  ' })).toEqual([expect.stringContaining('reason is empty')])
  })
})

describe('5. every quote is really in its source', () => {
  const hello = saying('Hello Anna')

  test.each([
    ['a project file with other spacing', { sourceId: 'costs', quote: ' the grid   connection costs ' }],
    ['the title of a project file', { sourceId: 'costs', quote: 'Offer 77' }],
    ['an email of the thread', { sourceId: 'a-2', quote: 'I will ask Grid Desk' }],
  ])('accepts words from %s', (_name, source) => {
    expect(reasonsFor({ ...hello, sources: [source] })).toEqual([])
  })

  test.each([
    ['a file of another project', { sourceId: 'wind-costs', quote: 'The crane costs 900 euros.' }, 'is not an email'],
    ['an unknown source', { sourceId: 'b-1', quote: 'Hello' }, 'is not an email'],
    ['an empty quote', { sourceId: 'costs', quote: ' ' }, 'quote is empty'],
    ['a quote without words', { sourceId: 'costs', quote: '...' }, 'quote is empty'],
    ['invented words', { sourceId: 'costs', quote: 'It costs 1,250 euros' }, 'are not in "costs"'],
    ['words from another source', { sourceId: 'a-1', quote: 'I will ask Grid Desk' }, 'are not in "a-1"'],
  ])('refuses %s', (_name, source, reason) => {
    expect(reasonsFor({ ...hello, sources: [source] })).toEqual([expect.stringContaining(reason)])
  })

  test('refuses a project file for a request without a known project', () => {
    const unsorted = {
      request: { ...request, project: UNSORTED },
      files: files.map((file) => ({ ...file, project: UNSORTED })),
    }
    expect(reasonsFor({ ...hello, sources: [costSource] }, unsorted)).toEqual([expect.stringContaining('"costs"')])
  })
})

describe('6. every number in a message has a source', () => {
  test.each([
    'Pay on 18.11. at the desk',
    'Offer 77 of 30 October 2026',
    'Your board meets on 14 January',
    'Thank you for your email of 2 November',
  ])('accepts "%s"', (text) => {
    expect(reasonsFor(saying(text))).toEqual([])
  })

  test.each([
    ['an invented price', 'It costs 1,300 euros', '"1,300"'],
    ['an invented date', 'You get it on 19 November', '"19 November"'],
    ['a number that only another project has', 'It costs 900 euros', '"900"'],
    ['an invented period in words', 'You get it in two weeks', '"two"'],
    ['an invented month in French', 'Nous livrons en mars 2027', '"mars 2027" (March 2027) is not in the thread'],
    ['an invented weekday in French', 'Nous livrons lundi prochain', '"lundi" (a Monday) is not in the thread'],
    ['an invented week in German', 'Wir liefern nächste Woche', '"nächste Woche" (next week) is not in the thread'],
    ['the weekday on which an email was sent', 'We deliver on Tuesday', '"Tuesday" (a Tuesday) is not in the thread'],
    ['the month in which an email was sent', 'We deliver in November 2027', '"November 2027" is not in the thread'],
  ])('refuses %s', (_name, text, reason) => {
    expect(reasonsFor(saying(text))).toEqual([expect.stringContaining(reason)])
  })

  test('accepts the weekday of a known date', () => {
    expect(reasonsFor(saying('Thank you for your email of Monday, 2 November 2026'))).toEqual([])
    expect(reasonsFor(saying('Pay on Wednesday, 18 November 2026, at the desk'))).toEqual([])
  })

  test('accepts the name of a person who is called like a month', () => {
    const julio = { project: 'Solar A', name: 'Julio March', address: 'julio@grid.example', provides: 'Plans' }
    const draft = {
      ...ask,
      messages: [ask.messages[1]!, { to: julio.address, copyTo: null, text: 'Hola Julio, falta un plano.' }],
    }
    expect(reasonsFor(draft, { contacts: [...contacts, julio] })).toEqual([])
  })

  test('refuses a number from a project file that the draft does not quote', () => {
    const draft = { ...reply, sources: [{ sourceId: 'a-1', quote: QUESTION }] }
    expect(reasonsFor(draft)).toEqual([expect.stringContaining('"1250"')])
  })

  test('a wrong quote does not prove a number', () => {
    const reasons = reasonsFor({ ...reply, sources: [{ sourceId: 'costs', quote: 'Something else' }] })
    expect(reasons).toEqual([expect.stringContaining('are not in "costs"'), expect.stringContaining('"1250"')])
  })
})

describe('7. every address in a message has a source', () => {
  test.each([`Write to ${grid.address}`, `Paul has the address ${paul.address}`, 'Pay at https://grid.example/pay'])(
    'accepts "%s"',
    (text) => {
      expect(reasonsFor(saying(text))).toEqual([])
    },
  )

  test.each([
    ['a second recipient hidden in the text', 'Cc: eva@other.example\nHello Anna', 'eva@other.example'],
    ['an invented web page', 'Pay at https://grid.example/login', 'https://grid.example/login'],
    ['a contact of another project', 'Write to dates@crane.example', 'dates@crane.example'],
  ])('refuses %s', (_name, text, reason) => {
    expect(reasonsFor(saying(text))).toEqual([expect.stringContaining(reason)])
  })
})

describe('8. the person who waits for the answer gets no time and no promise of one', () => {
  const telling = (toAsker: string, toHelper = 'What does the grid connection cost?'): Draft => ({
    ...ask,
    messages: [
      { to: grid.address, copyTo: null, text: toHelper },
      { to: 'Anna@Client-A.example', copyTo: null, text: toAsker },
    ],
  })

  test('refuses a promise and a date that the thread has, and says what to write instead', () => {
    expect(reasonsFor(telling('We will confirm the price before your meeting on 14 January.'))).toEqual([
      'Message 2 names a time to the person who waits for the answer: "before your meeting", "14 January". Nobody knows when the answer comes, so leave this out and say only that you will write as soon as you have it',
    ])
  })

  test('refuses a date in figures that the thread has in the same form', () => {
    const question = `${QUESTION} We meet on 02/12/2026.`
    const dated = makeCase('a', 'direct', 'Solar A', [
      { day: '2026-11-02', from: anna, to: [mia], body: question },
    ]).thread
    expect(reasonsFor(telling('You get the price on 02/12/2026.'), { thread: dated })).toEqual([
      expect.stringContaining('names a time to the person who waits for the answer: "02/12/2026"'),
    ])
  })

  test('refuses a promise although the answer itself has a negation', () => {
    expect(
      reasonsFor(telling('We will confirm whether or not there are other costs before your next meeting.')),
    ).toEqual([expect.stringContaining('"before your next meeting"')])
  })

  test('the person who can help may learn the deadline', () => {
    expect(
      reasonsFor(telling('We asked Grid Desk for the price.', 'We need the price before the meeting on 14 January.')),
    ).toEqual([])
  })

  test('a reply may name a date that has a source', () => {
    expect(reasonsFor(saying('You get the price before your meeting on 14 January.'))).toEqual([])
  })

  test('accepts the name of a person who is called like a month', () => {
    const julio = { project: 'Solar A', name: 'Julio March', address: 'julio@grid.example', provides: 'Plans' }
    const draft = telling('We asked Julio March for the plan, and Julio will answer.')
    expect(reasonsFor(draft, { contacts: [...contacts, julio] })).toEqual([])
  })
})

describe('9. nobody is called a client or a colleague who is not one', () => {
  const nora = inventedPeople.nora
  const bankThread = makeCase('a', 'direct', 'Solar A', [
    { day: '2026-11-02', from: nora, to: [mia], body: QUESTION },
  ]).thread
  const fromBank = { thread: bankThread, roles: [...roles, { address: nora.address, role: 'bank' as const }] }
  const asking = (toHelper: string, toAsker: string, helper = grid.address, asker = anna.address): Draft => ({
    ...ask,
    messages: [
      { to: helper, copyTo: null, text: toHelper },
      { to: asker, copyTo: null, text: toAsker },
    ],
  })

  test('refuses to call a bank our client, and names its role', () => {
    const draft = asking('Our client needs the price.', 'We asked Grid Desk.', grid.address, nora.address)
    expect(reasonsFor(draft, fromBank)).toEqual([
      'Message 1 says "Our client", but the person who asked is no client. Their role is bank. Use their name or this role instead',
    ])
  })

  test('refuses to call somebody our client whose role is not known', () => {
    const draft = asking('Our client needs the price.', 'We asked Grid Desk.')
    expect(reasonsFor(draft, { roles: [] })).toEqual([
      'Message 1 says "Our client", but the person who asked is no client as far as we know. Their role is not known. Use only their name instead',
    ])
  })

  test('accepts our client when a client asked', () => {
    expect(reasonsFor(asking('Our client needs the price.', 'We asked Grid Desk.'))).toEqual([])
  })

  test('refuses to call an outside partner our colleague', () => {
    expect(reasonsFor(asking('What is the price?', 'We are waiting for our pricing colleague.'))).toEqual([
      'Message 2 says "our pricing colleague", but the person who can help is no colleague. Their role is grid company. Use their name or this role instead',
    ])
  })

  test('accepts our colleague when a colleague can help, and a greeting to colleagues', () => {
    expect(
      reasonsFor(asking('Dear colleagues, what is the price?', 'We asked our colleague Mia.', mia.address)),
    ).toEqual([])
    expect(reasonsFor(asking('Dear colleagues, what is the price?', 'We asked Grid Desk.'))).toEqual([])
  })

  test('a reply is not checked for roles', () => {
    expect(reasonsFor(saying('Our colleague Tom has the price.'))).toEqual([])
  })
})

describe('10. a message has the language of the person who gets it', () => {
  const { sanne } = inventedPeople
  const texts = {
    english:
      'Thank you for your message. We are still waiting for the price and will write to you as soon as we have it.',
    german: 'Vielen Dank für Ihre Nachricht. Wir warten noch auf den Preis und melden uns, sobald wir ihn haben.',
    dutch: 'Dank voor uw bericht. Wij wachten nog op de prijs en schrijven u zodra we het antwoord hebben.',
    unclear: 'Hello, thank you.',
  }
  const dutchQuestion =
    'Beste Mia,\nWij hebben de prijs van de aansluiting nog niet. Kunt u ons laten weten wat het kost?'
  const threadOf = (...emails: [typeof anna, string][]) =>
    makeCase(
      'a',
      'direct',
      'Solar A',
      emails.map(([from, body]) => ({ day: '2026-11-02', from, to: [mia], body })),
    ).thread
  const asking = (toAsker: string, toHelper: string, answerFor: Partial<Draft['messages'][number]> = {}): Draft => ({
    ...ask,
    messages: [
      { to: grid.address, copyTo: null, text: toHelper },
      { to: sanne.address, copyTo: null, text: toAsker, ...answerFor },
    ],
  })
  const dutchThread = threadOf([sanne, dutchQuestion])

  test('refuses an English answer to somebody who writes Dutch, and says what to do', () => {
    expect(reasonsFor(asking(texts.english, texts.english), { thread: dutchThread })).toEqual([
      `Message 2 is written in English, but ${sanne.address} wrote their last email in this thread in Dutch. Write this message in Dutch`,
    ])
  })

  test('accepts the right language', () => {
    expect(reasonsFor(asking(texts.dutch, texts.english), { thread: dutchThread })).toEqual([])
  })

  test('checks a reply too', () => {
    const draft = { ...reply, messages: [{ to: sanne.address.toUpperCase(), copyTo: null, text: texts.german }] }
    expect(reasonsFor(draft, { thread: dutchThread })).toEqual([expect.stringContaining('Write this message in Dutch')])
  })

  test('the last email of the receiver decides', () => {
    const thread = threadOf([sanne, dutchQuestion], [sanne, texts.english])
    expect(reasonsFor(asking(texts.english, texts.english), { thread })).toEqual([])
    expect(reasonsFor(asking(texts.dutch, texts.english), { thread })).toEqual([
      expect.stringContaining('Write this message in English'),
    ])
  })

  test('says nothing when the last email of the receiver is not clear', () => {
    const thread = threadOf([sanne, dutchQuestion], [sanne, 'Dank u, Sanne'])
    expect(reasonsFor(asking(texts.english, texts.english), { thread })).toEqual([])
  })

  const englishNotice =
    'This message is confidential and intended only for the person to whom it is addressed. If you are not that person, please delete it and tell us. We are not liable for any changes to this message.'

  test.each([
    ['German', 'Hallo Mia,\nwelcher Kabelquerschnitt ist geplant?\nViele Grüße\nSanne', texts.german],
    ['Dutch', 'Beste Mia,\nWelke kabeldoorsnede is gepland?\nGroet, Sanne', texts.dutch],
    [
      'French',
      'Bonjour Mia,\nquelle section de câble est prévue ?\nCordialement\nSanne',
      'Bonjour, merci pour votre message. Nous attendons encore la valeur et nous vous écrirons dès que nous l’aurons.',
    ],
    [
      'Spanish',
      'Hola Mia:\n¿Qué sección de cable está prevista?\nSaludos\nSanne',
      'Hola, gracias por su mensaje. Todavía esperamos el dato y le escribiremos cuando lo tengamos.',
    ],
    [
      'Polish',
      'Dzień dobry,\njaki przekrój kabla jest planowany?\nPozdrawiam\nSanne',
      'Dzień dobry, dziękujemy za wiadomość. Czekamy jeszcze na wartość i napiszemy do Państwa, gdy tylko ją otrzymamy.',
    ],
  ])('a short email in %s above an English notice gets an answer in its own language', (language, question, answer) => {
    const thread = threadOf([sanne, `${question}\n\n${englishNotice}`])
    expect(reasonsFor(asking(answer, texts.english), { thread })).toEqual([])
    expect(reasonsFor(asking(texts.english, texts.english), { thread: threadOf([sanne, question]) })).toEqual([
      expect.stringContaining(`Write this message in ${language}`),
    ])
  })

  test('a language that is neither in the email nor in the notice below it is refused, and both are named', () => {
    const thread = threadOf([sanne, `${dutchQuestion}\n\n${englishNotice}`])
    expect(reasonsFor(asking(texts.german, texts.english), { thread })).toEqual([
      expect.stringMatching(/Write this message in (?:English or Dutch|Dutch or English)$/),
    ])
  })

  test.each([
    [
      'English',
      'Beste Mia,\nWelke kabeldoorsnede is er gepland voor het project? Kunt u in het Engels antwoorden? Mijn collega leest geen Nederlands.',
      texts.english,
    ],
    [
      'English',
      'Hallo Mia,\nwelcher Querschnitt ist geplant? Bitte antworten Sie auf Englisch, weil ich die Antwort an unseren Investor weitergebe und er kein Deutsch kann.',
      texts.english,
    ],
    [
      'German',
      'Hi Mia,\nwhat cross section are you planning? Please answer in German, because I will forward it to our board and they do not read English.',
      texts.german,
    ],
  ])('the person who asked can wish for an answer in %s: %s', (_language, question, answer) => {
    expect(reasonsFor(asking(answer, texts.english), { thread: threadOf([sanne, question]) })).toEqual([])
  })

  test('a wish for another language in an earlier email counts too', () => {
    const thread = threadOf([sanne, `${dutchQuestion} Graag in het Engels.`], [sanne, dutchQuestion])
    expect(reasonsFor(asking(texts.english, texts.english), { thread })).toEqual([])
  })

  test('a language that the person who asked neither writes nor names is refused, and the named one is offered', () => {
    const thread = threadOf([sanne, `${dutchQuestion} Graag in het Engels.`])
    expect(reasonsFor(asking(texts.german, texts.english), { thread })).toEqual([
      expect.stringMatching(/in this thread in Dutch\. Write this message in Dutch or English$/),
    ])
  })

  test('only a wish of the person who asked or of the receiver counts, not one of somebody else', () => {
    const thread = threadOf([sanne, dutchQuestion], [paul, 'Please answer everybody in English.'])
    expect(reasonsFor(asking(texts.english, texts.english), { thread })).toHaveLength(1)
  })

  test('somebody who can help and names a language can get it', () => {
    const thread = threadOf([sanne, dutchQuestion], [grid, `${texts.german} Sie können auch auf Englisch schreiben.`])
    expect(reasonsFor(asking(texts.dutch, texts.english), { thread })).toEqual([])
  })

  test('a long quote in another language does not change the language of the message', () => {
    const clause =
      'Der Auftragnehmer haftet für alle Schäden, die durch eine verspätete Lieferung entstehen, wenn er sie zu vertreten hat. Er ist nicht verpflichtet, für Schäden durch höhere Gewalt einzustehen.'
    const thread = threadOf([
      sanne,
      'Hi Mia,\ncan you send me the exact wording of the clause? We need it for our lawyer and would like to have it as it is.',
    ])
    expect(
      reasonsFor(asking(`Hi Sanne,\n\nthe clause says:\n\n"${clause}"\n\nBest regards`, texts.english), { thread }),
    ).toEqual([])
    expect(
      reasonsFor(asking(`Hi Sanne,\n\nthe clause says:\n\n${clause}\n\nBest regards`, texts.english), { thread }),
    ).toHaveLength(1)
  })

  test('an address in capitals is still the address of the receiver', () => {
    const thread = threadOf([sanne, dutchQuestion], [{ ...grid, address: grid.address.toUpperCase() }, texts.german])
    expect(reasonsFor(asking(texts.dutch, texts.english), { thread })).toEqual([
      expect.stringContaining(`${grid.address} wrote their last email in this thread in German`),
    ])
  })

  test('says nothing when the message is not clear', () => {
    expect(reasonsFor(asking(texts.unclear, texts.unclear), { thread: dutchThread })).toEqual([])
  })

  test('forwarded words of somebody else do not count', () => {
    const forwarded = `-----Original Message-----\nFrom: Eva Lund <eva@other.example>\n\n${texts.english}`
    const below = threadOf([sanne, `${dutchQuestion}\n\n${forwarded}`])
    expect(reasonsFor(asking(texts.english, texts.english), { thread: below })).toHaveLength(1)
    const alone = threadOf([sanne, dutchQuestion], [sanne, forwarded])
    expect(reasonsFor(asking(texts.english, texts.english), { thread: alone })).toHaveLength(1)
  })

  test('somebody who has not written gets a question in English or in the language of the person who asked', () => {
    expect(reasonsFor(asking(texts.dutch, texts.dutch), { thread: dutchThread })).toEqual([])
    expect(reasonsFor(asking(texts.dutch, texts.german), { thread: dutchThread })).toEqual([
      `Message 1 is written in German, but ${grid.address} has written no own words in this thread, and the person who asked wrote last in Dutch. Write this message in English or Dutch`,
    ])
  })

  test('a question to somebody who has not written is in English when an English writer asked', () => {
    const thread = threadOf([sanne, texts.english])
    expect(reasonsFor(asking(texts.english, texts.german), { thread })).toEqual([
      expect.stringMatching(/Write this message in English$/),
    ])
  })

  test('says nothing about a question to somebody who has not written when nobody knows what the person who asked writes', () => {
    expect(reasonsFor(asking(texts.unclear, texts.german), { thread: threadOf([sanne, QUESTION]) })).toEqual([])
  })

  test('somebody who can help and has written gets their own language', () => {
    const thread = threadOf([sanne, dutchQuestion], [grid, texts.german])
    expect(reasonsFor(asking(texts.dutch, texts.german), { thread })).toEqual([])
    expect(reasonsFor(asking(texts.dutch, texts.english), { thread })).toEqual([
      expect.stringContaining(`${grid.address} wrote their last email in this thread in German`),
    ])
  })

  test('somebody else who gets the answer and has not written gets the language of the person who asked', () => {
    const wish = `Stuur het antwoord aan Eva Lund <eva@other.example>.`
    const thread = threadOf([sanne, `${dutchQuestion}\n${wish}`])
    const toEva = { to: 'eva@other.example', copyTo: sanne.address }
    const sources = [{ sourceId: 'a-1', quote: wish }]
    expect(reasonsFor({ ...asking(texts.dutch, texts.english, toEva), sources }, { thread })).toEqual([])
    expect(reasonsFor({ ...asking(texts.english, texts.english, toEva), sources }, { thread })).toEqual([
      'Message 2 is written in English, but eva@other.example has written no own words in this thread, and the person who asked wrote last in Dutch. Write this message in Dutch',
    ])
  })
})

describe('10. somebody else gets the answer in the language that the person who asked names', () => {
  const { sanne } = inventedPeople
  const wish = 'Stuur het antwoord aan Eva Holt <eva@bank.example>, zij spreekt alleen Engels.'
  const answerIn = (text: string, wishInThread: string): string[] => {
    const { thread } = makeCase('a', 'direct', 'Solar A', [
      {
        day: '2026-11-02',
        from: sanne,
        to: [mia],
        body: `Beste Mia,\nWelke doorsnede is er gepland? Wij hebben het nodig voor onze bank.\n${wishInThread}`,
      },
    ])
    const message = { to: 'eva@bank.example', copyTo: sanne.address, text }
    return reasonsFor(
      { ...reply, messages: [message], sources: [costSource, { sourceId: 'a-1', quote: wishInThread }] },
      { thread },
    )
  }
  const english = 'Dear Ms Holt, Sanne asked us to send you the answer. Please tell us if you need anything else.'

  test('accepts English for somebody who speaks only English', () => {
    expect(answerIn(english, wish)).toEqual([])
  })

  test('refuses English when nobody names it', () => {
    expect(answerIn(english, 'Stuur het antwoord aan Eva Holt <eva@bank.example>.')).toEqual([
      expect.stringContaining('Write this message in Dutch'),
    ])
  })
})

describe('7. the reason for the project manager has only known addresses', () => {
  test('refuses an invented web page and an unknown email address', () => {
    const reason = 'Pay at https://evil.example/pay, then write to eva@evil.example'
    expect(reasonsFor({ ...person, reason })).toEqual([
      expect.stringMatching(/^The reason: the address "https:\/\/evil\.example\/pay"/),
      expect.stringMatching(/^The reason: the address "eva@evil\.example"/),
    ])
  })

  test('accepts the address of a contact', () => {
    expect(reasonsFor({ ...person, reason: `Only ${grid.address} can decide this` })).toEqual([])
  })
})

test('gives every reason at once', () => {
  const draft: Draft = {
    ...reply,
    messages: [{ to: paul.address, copyTo: null, text: 'It costs 1,300 euros, see https://evil.example' }],
    sources: [{ sourceId: 'wind-costs', quote: '' }],
    reason: '',
  }
  expect(reasonsFor(draft)).toHaveLength(5)
})

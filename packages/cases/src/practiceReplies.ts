import { inventedPeople, makeCase, type Case } from '@open-requests/core/case'

const { mia, tom, jana, paul, lena, luc, carmen, sanne, nora, greta, grid } = inventedPeople

const casesByWhatTheyTest = {
  remindersWithoutAnyReply: makeCase(
    'p29',
    'direct',
    'Wind E foundation drawings',
    [
      {
        day: '2026-10-12',
        from: luc,
        to: [mia],
        body: 'Hi Mia,\nwhen will we receive the foundation drawings for Wind E?\nBest, Luc',
      },
      {
        day: '2026-10-26',
        from: luc,
        to: [mia],
        body: 'Hi Mia,\na friendly reminder, as I have not heard back. When will we receive the foundation drawings for Wind E?\nLuc',
      },
      {
        day: '2026-11-09',
        from: luc,
        to: [mia],
        body: 'Hi Mia,\nthird attempt :) The foundation drawings are still missing on our side and the contractor is getting nervous.\nLuc',
      },
    ],
    [{ emailNumber: 1, quote: 'when will we receive the foundation drawings for Wind E?' }],
  ),

  reminderThatAddsAnotherQuestion: makeCase(
    'p30',
    'two-questions',
    'Heat Pump H borehole test',
    [
      {
        day: '2026-11-03',
        from: sanne,
        to: [mia],
        body: 'Hello Mia,\ncan you share the result of the borehole test for Heat Pump H?\nSanne',
      },
      {
        day: '2026-11-16',
        from: sanne,
        to: [mia],
        body: 'Hello Mia,\nI am still waiting for the result of the borehole test. Also, how deep will the final boreholes be?\nSanne',
      },
    ],
    [
      { emailNumber: 1, quote: 'can you share the result of the borehole test for Heat Pump H?' },
      { emailNumber: 2, quote: 'Also, how deep will the final boreholes be?' },
    ],
  ),

  senderFoundTheAnswerAlone: makeCase(
    'p31',
    'answered',
    'Storage C fire report',
    [
      {
        day: '2026-11-09',
        from: paul,
        to: [mia],
        body: 'Hi Mia, can you send me the fire safety report for Storage C again? I must have deleted it.',
      },
      {
        day: '2026-11-09',
        from: mia,
        to: [paul],
        body: 'Hi Paul, I am in a meeting and will look for it this afternoon.',
      },
      { day: '2026-11-09', from: paul, to: [mia], body: 'Never mind, found it in my downloads. No need to send it.' },
    ],
    [
      {
        emailNumber: 1,
        quote: 'Hi Mia, can you send me the fire safety report for Storage C again?',
        status: 'answered',
      },
    ],
  ),

  onlyOneQuestionTakenBack: makeCase(
    'p32',
    'partly-answered',
    'Solar D fence and gate',
    [
      {
        day: '2026-11-10',
        from: lena,
        to: [mia],
        body: 'Hi Mia,\nhow high is the fence around Solar D? And on which side is the main gate?\nLena',
      },
      {
        day: '2026-11-11',
        from: tom,
        to: [lena],
        cc: [mia],
        body: 'Hi Lena, Mia is travelling. We will get back to you this week.',
      },
      {
        day: '2026-11-12',
        from: lena,
        to: [tom],
        cc: [mia],
        body: 'Hi Tom,\nforget the fence height, it is on the drawing. We only need the side of the main gate now.\nLena',
      },
    ],
    [
      { emailNumber: 1, quote: 'how high is the fence around Solar D?', status: 'answered' },
      { emailNumber: 1, quote: 'And on which side is the main gate?' },
    ],
  ),

  colleagueGivesTheAnswer: makeCase(
    'p33',
    'answered',
    'Trucks for Biogas G',
    [
      {
        day: '2026-11-04',
        from: greta,
        to: [mia],
        body: 'Dear Ms Berg,\nwill the trucks for Biogas G use the road past my barn?\nGreta Holm',
      },
      {
        day: '2026-11-05',
        from: jana,
        to: [greta],
        cc: [mia],
        body: 'Dear Ms Holm,\nI am the civil engineer on this project. No, the trucks will only use the northern road.\nJana Weiss',
      },
    ],
    [{ emailNumber: 1, quote: 'will the trucks for Biogas G use the road past my barn?', status: 'answered' }],
  ),

  replyAboutSomethingElse: makeCase(
    'p34',
    'direct',
    'Hydrogen F water',
    [
      {
        day: '2026-11-05',
        from: carmen,
        to: [mia],
        body: 'Hi Mia,\nhow much water will Hydrogen F need per day?\nCarmen',
      },
      {
        day: '2026-11-06',
        from: mia,
        to: [carmen],
        body: 'Hi Carmen,\nthe water connection will be on the east side, next to the pump house.\nMia',
      },
    ],
    [{ emailNumber: 1, quote: 'how much water will Hydrogen F need per day?' }],
  ),

  replyWithOnlyAnAttachment: makeCase(
    'p35',
    'answered',
    'Solar D documents',
    [
      {
        day: '2026-11-10',
        from: grid,
        to: [mia],
        body: 'Dear Ms Berg,\nplease provide the single-line diagram for Solar D.\nGrid Desk',
      },
      { day: '2026-11-12', from: mia, to: [grid], body: '[Attachment: Solar-D_single-line-diagram_rev3.pdf]' },
    ],
    [{ emailNumber: 1, quote: 'please provide the single-line diagram for Solar D.', status: 'answered' }],
  ),

  outOfOfficeReply: makeCase(
    'p36',
    'holding-reply',
    'Wind E insurance',
    [
      {
        day: '2026-11-11',
        from: luc,
        to: [mia],
        body: 'Hi Mia,\nwho insures the turbines of Wind E during construction?\nLuc',
      },
      {
        day: '2026-11-11',
        from: mia,
        to: [luc],
        body: 'Automatic reply: Thank you for your message. I am out of the office until 23 November and will answer after my return. In urgent cases, please contact Tom Falk.\nMia Berg',
      },
    ],
    [{ emailNumber: 1, quote: 'who insures the turbines of Wind E during construction?' }],
  ),

  answerAfterReminder: makeCase(
    'p37',
    'answered',
    'Loan documents Solar D',
    [
      {
        day: '2026-10-20',
        from: nora,
        to: [mia],
        body: 'Dear Ms Berg,\ncould you send us the signed land lease for Solar D?\nNora Finch',
      },
      {
        day: '2026-10-30',
        from: nora,
        to: [mia],
        body: 'Dear Ms Berg,\nthis is a reminder: we still need the signed land lease for Solar D.\nNora Finch',
      },
      {
        day: '2026-11-02',
        from: mia,
        to: [nora],
        body: 'Dear Ms Finch,\nplease excuse the delay. The signed lease is attached.\nMia Berg',
      },
    ],
    [{ emailNumber: 1, quote: 'could you send us the signed land lease for Solar D?', status: 'answered' }],
  ),

  wrongDocumentSent: makeCase(
    'p38',
    'direct',
    'Hydrogen F layout',
    [
      {
        day: '2026-11-10',
        from: carmen,
        to: [mia],
        body: 'Hi Mia,\nplease send us the current layout plan for Hydrogen F.\nCarmen',
      },
      {
        day: '2026-11-11',
        from: mia,
        to: [carmen],
        body: 'Hi Carmen, here is the layout plan.\n[Attachment: layout_2025.pdf]',
      },
      {
        day: '2026-11-12',
        from: carmen,
        to: [mia],
        body: 'Hi Mia,\nthanks, but this is the plan from last year, and we asked for the current one.\nCarmen',
      },
    ],
    [{ emailNumber: 1, quote: 'please send us the current layout plan for Hydrogen F.' }],
  ),

  colleagueStepsInDuringAbsence: makeCase(
    'p39',
    'answered',
    'Heat Pump H noise',
    [
      {
        day: '2026-11-12',
        from: sanne,
        to: [mia],
        cc: [tom],
        body: 'Hi Mia,\nwhat is the noise level of the outdoor units at Heat Pump H?\nSanne',
      },
      { day: '2026-11-12', from: mia, to: [sanne], body: 'Automatic reply: I am out of the office until 23 November.' },
      {
        day: '2026-11-13',
        from: tom,
        to: [sanne],
        cc: [mia],
        body: 'Hi Sanne,\nMia is away, so I am stepping in. It is 52 dB(A) at a distance of one metre.\nTom',
      },
    ],
    [{ emailNumber: 1, quote: 'what is the noise level of the outdoor units at Heat Pump H?', status: 'answered' }],
  ),
}

export const replyCases: Case[] = Object.values(casesByWhatTheyTest)

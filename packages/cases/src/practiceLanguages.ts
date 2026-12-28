import { inventedPeople, makeCase, type Case } from '@open-requests/core/case'

const { mia, lena, luc, carmen, sanne, piotr, grid } = inventedPeople

const casesByWhatTheyTest = {
  germanWithoutReply: makeCase(
    'p61',
    'german',
    'Baugenehmigung',
    [
      {
        day: '2026-11-13',
        from: lena,
        to: [mia],
        body: 'Hallo Mia,\nkönntest du mir bitte den aktuellen Stand der Baugenehmigung für den Solarpark D mitteilen? Die Module sind schon bestellt.\nLiebe Grüße\nLena',
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'könntest du mir bitte den aktuellen Stand der Baugenehmigung für den Solarpark D mitteilen?',
      },
    ],
  ),

  frenchWithPromiseToCheck: makeCase(
    'p62',
    'german',
    'Livraison du transformateur',
    [
      {
        day: '2026-11-04',
        from: luc,
        to: [mia],
        body: 'Bonjour Mia,\nPouvez-vous me dire quand le transformateur du parc éolien E sera livré ?\nCordialement,\nLuc',
      },
      { day: '2026-11-05', from: mia, to: [luc], body: 'Bonjour Luc,\nJe me renseigne et je reviens vers vous.\nMia' },
    ],
    [{ emailNumber: 1, quote: 'Pouvez-vous me dire quand le transformateur du parc éolien E sera livré ?' }],
  ),

  spanishPartlyAnswered: makeCase(
    'p63',
    'german',
    'Datos del electrolizador',
    [
      {
        day: '2026-11-10',
        from: carmen,
        to: [mia],
        body: 'Hola Mia:\n¿Cuál es la potencia final del electrolizador de Hidrógeno F? También necesitamos el calendario de la obra.\nSaludos,\nCarmen',
      },
      { day: '2026-11-12', from: mia, to: [carmen], body: 'Hola Carmen:\nLa potencia final es de 10 MW.\nMia' },
    ],
    [
      { emailNumber: 1, quote: '¿Cuál es la potencia final del electrolizador de Hidrógeno F?', status: 'answered' },
      { emailNumber: 1, quote: 'También necesitamos el calendario de la obra.' },
    ],
  ),

  polishWithoutQuestionMark: makeCase(
    'p64',
    'german',
    'Drogi dojazdowe',
    [
      {
        day: '2026-11-16',
        from: piotr,
        to: [mia],
        body: 'Dzień dobry,\nproszę o przesłanie mapy dróg dojazdowych dla projektu Farma wiatrowa E.\nZ poważaniem\nPiotr Zielak',
      },
    ],
    [{ emailNumber: 1, quote: 'proszę o przesłanie mapy dróg dojazdowych dla projektu Farma wiatrowa E.' }],
  ),

  dutchAskedIndirectly: makeCase(
    'p65',
    'german',
    'Vergunning',
    [
      {
        day: '2026-10-22',
        from: sanne,
        to: [mia],
        body: 'Beste Mia,\nIk hoor graag of de vergunning voor Warmtepomp H al binnen is.\nGroet,\nSanne',
      },
    ],
    [{ emailNumber: 1, quote: 'Ik hoor graag of de vergunning voor Warmtepomp H al binnen is.' }],
  ),

  germanQuestionAnsweredInEnglish: makeCase(
    'p66',
    'answered',
    'Kabel Solar D',
    [
      {
        day: '2026-11-11',
        from: grid,
        to: [mia],
        body: 'Sehr geehrte Frau Berg,\nwelche Kabellänge haben Sie für Solar D geplant?\nMit freundlichen Grüßen\nGrid Desk',
      },
      { day: '2026-11-12', from: mia, to: [grid], body: 'Dear colleagues,\nwe have planned 1.4 km.\nMia Berg' },
    ],
    [{ emailNumber: 1, quote: 'welche Kabellänge haben Sie für Solar D geplant?', status: 'answered' }],
  ),
}

export const languageCases: Case[] = Object.values(casesByWhatTheyTest)

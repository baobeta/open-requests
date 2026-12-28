import { inventedPeople, makeCase, type Case } from '@open-requests/core/case'
import type { Person } from '@open-requests/core/mail'

const { mia, tom, jana } = inventedPeople

const {
  ruth,
  callum,
  birgit,
  owen,
  camille,
  marlies,
  priya,
  jonas,
  samuel,
  hanne,
  lucia,
  magdalena,
  helga,
  denise,
  gregor,
  imran,
  wouter,
  bastien,
  leonie,
  andres,
  judith,
  erin,
  stefanie,
  tomasz,
  hugh,
  colin,
} = {
  ruth: { name: 'Ruth Adeyemi', address: 'ruth@harbour-cold.example' },
  callum: { name: 'Callum Reid', address: 'callum@glenmuir-estate.example' },
  birgit: { name: 'Birgit Sommer', address: 'birgit@stadtwerke-auental.example' },
  owen: { name: 'Owen Pritchard', address: 'owen@pritchard-dairy.example' },
  camille: { name: 'Camille Perrin', address: 'camille@soleil-coteaux.example' },
  marlies: { name: 'Marlies Koning', address: 'marlies@polderwind.example' },
  priya: { name: 'Priya Nair', address: 'priya@meridian-lending.example' },
  jonas: { name: 'Jonas Reuter', address: 'jonas@reuter-agrar.example' },
  samuel: { name: 'Samuel Okoro', address: 'samuel@okoro-survey.example' },
  hanne: { name: 'Hanne Vester', address: 'hanne@vester-marina.example' },
  lucia: { name: 'Lucía Ortega', address: 'lucia@campo-claro.example' },
  magdalena: { name: 'Magdalena Wrona', address: 'magdalena@eko-wrona.example' },
  helga: { name: 'Helga Thorsen', address: 'helga@thorsen-wind.example' },
  denise: { name: 'Denise Walcott', address: 'denise@parish-council.example' },
  gregor: { name: 'Gregor Lutz', address: 'gregor@netz-suedtal.example' },
  imran: { name: 'Imran Shah', address: 'imran@shah-haulage.example' },
  wouter: { name: 'Wouter Smit', address: 'wouter@gemeente-ijsselhoek.example' },
  bastien: { name: 'Bastien Roche', address: 'bastien@roche-avocats.example' },
  leonie: { name: 'Leonie Marsh', address: 'leonie@marsh-pension.example' },
  andres: { name: 'Andrés Vidal', address: 'andres@vidal-energia.example' },
  judith: { name: 'Judith Ahrens', address: 'judith@kirche-altmoor.example' },
  erin: { name: 'Erin Doyle', address: 'erin@doyle-greenhouses.example' },
  stefanie: { name: 'Stefanie Kolb', address: 'stefanie@kolb-spedition.example' },
  tomasz: { name: 'Tomasz Gajda', address: 'tomasz@powiat-lesna.example' },
  hugh: { name: 'Hugh Lambert', address: 'hugh@lambert-orchards.example' },
  colin: { name: 'Colin Frame', address: 'colin@frame-quarry.example' },
} satisfies Record<string, Person>

export const repliesWithoutMarks: Case[] = [
  makeCase(
    'e001',
    'holding-reply',
    'Raised modules along the quay',
    [
      {
        day: '2026-10-06',
        from: ruth,
        to: [mia],
        body: `Hello Mia,

the insurer of our cold store has started the yearly renewal, so I am collecting a few facts. May we stack empty pallets underneath the raised module rows along the quay?

Best wishes
Ruth Adeyemi
Facilities, Harbour Cold Store

This email and any attachments are confidential. If you are not the intended recipient, please delete it and tell the sender.`,
      },
      {
        day: '2026-10-07',
        from: mia,
        to: [ruth],
        body: `Hi Ruth,

you want to know if empty pallets may be stacked underneath the raised module rows along the quay. That is one for our fire engineer, I will raise it with him and get back to you.

Kind regards
Mia Berg
Project Manager

From: Ruth Adeyemi <ruth@harbour-cold.example>
Sent: Tuesday, 6 October 2026 11:00
To: Mia Berg <mia@firm.example>
Subject: Raised modules along the quay

Hello Mia,

the insurer of our cold store has started the yearly renewal, so I am collecting a few facts. May we stack empty pallets underneath the raised module rows along the quay?

Best wishes
Ruth Adeyemi
Facilities, Harbour Cold Store

This email and any attachments are confidential. If you are not the intended recipient, please delete it and tell the sender.`,
      },
    ],
    [{ emailNumber: 1, quote: 'May we stack empty pallets underneath the raised module rows along the quay?' }],
  ),
  makeCase(
    'e002',
    'answered',
    'Hardstanding at Glenmuir',
    [
      {
        day: '2026-09-15',
        from: callum,
        to: [tom],
        body: `Tom,

I have both drawings on the kitchen table. Which hardstanding would you go for, option A by the burn or option B by the quarry? And will the low bridge on the estate road carry the main crane?

Callum Reid
Glenmuir Estate`,
      },
      {
        day: '2026-09-16',
        from: tom,
        to: [callum],
        body: `Option B. And yes, it will, the crane crosses it in three parts.

Tom

________________________________
From: Callum Reid <callum@glenmuir-estate.example>
Sent: Tuesday, 15 September 2026 11:00
To: Tom Falk <tom@firm.example>
Subject: Hardstanding at Glenmuir

Tom,

I have both drawings on the kitchen table. Which hardstanding would you go for, option A by the burn or option B by the quarry? And will the low bridge on the estate road carry the main crane?

Callum Reid
Glenmuir Estate`,
      },
      {
        day: '2026-09-17',
        from: callum,
        to: [tom],
        body: `Grand. The drawing for A goes in the stove then.

Callum Reid
Glenmuir Estate

________________________________
From: Tom Falk <tom@firm.example>
Sent: Wednesday, 16 September 2026 11:00
To: Callum Reid <callum@glenmuir-estate.example>
Subject: Re: Hardstanding at Glenmuir

Option B. And yes, it will, the crane crosses it in three parts.

Tom

________________________________
From: Callum Reid <callum@glenmuir-estate.example>
Sent: Tuesday, 15 September 2026 11:00
To: Tom Falk <tom@firm.example>
Subject: Hardstanding at Glenmuir

Tom,

I have both drawings on the kitchen table. Which hardstanding would you go for, option A by the burn or option B by the quarry? And will the low bridge on the estate road carry the main crane?

Callum Reid
Glenmuir Estate`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'Which hardstanding would you go for, option A by the burn or option B by the quarry?',
        status: 'answered',
      },
      { emailNumber: 1, quote: 'And will the low bridge on the estate road carry the main crane?', status: 'answered' },
    ],
  ),
  makeCase(
    'e003',
    'partly-answered',
    'Solarpark Auental, Umbau der Schaltanlage',
    [
      {
        day: '2026-10-12',
        from: birgit,
        to: [tom],
        body: `Sehr geehrter Herr Falk,

für unsere Planung im nächsten Jahr fehlen uns noch zwei Angaben:

1. Auf welcher Spannungsebene speist der Solarpark Auental ein?
2. Wie lange bleibt die Schaltanlage während des Umbaus außer Betrieb?

Mit freundlichen Grüßen
Birgit Sommer
Stadtwerke Auental

Diese E-Mail enthält vertrauliche Informationen. Sollten Sie nicht der richtige Adressat sein, löschen Sie bitte diese Nachricht.`,
      },
      {
        day: '2026-10-14',
        from: tom,
        to: [birgit],
        body: `Sehr geehrte Frau Sommer,

zu 1: 20 kV.
Zu 2: Wie lange die Schaltanlage während des Umbaus außer Betrieb bleibt, stimme ich gerade mit der Montagefirma ab. Ich melde mich dazu.

Mit freundlichen Grüßen
Tom Falk

Von: Birgit Sommer <birgit@stadtwerke-auental.example>
Gesendet: Montag, 12. Oktober 2026 11:00
An: Tom Falk <tom@firm.example>
Betreff: Solarpark Auental, Umbau der Schaltanlage

Sehr geehrter Herr Falk,

für unsere Planung im nächsten Jahr fehlen uns noch zwei Angaben:

1. Auf welcher Spannungsebene speist der Solarpark Auental ein?
2. Wie lange bleibt die Schaltanlage während des Umbaus außer Betrieb?

Mit freundlichen Grüßen
Birgit Sommer
Stadtwerke Auental

Diese E-Mail enthält vertrauliche Informationen. Sollten Sie nicht der richtige Adressat sein, löschen Sie bitte diese Nachricht.`,
      },
      {
        day: '2026-10-15',
        from: birgit,
        to: [tom],
        body: `Sehr geehrter Herr Falk,

vielen Dank, die 20 kV habe ich eingetragen.

Mit freundlichen Grüßen
Birgit Sommer
Stadtwerke Auental

Von: Tom Falk <tom@firm.example>
Gesendet: Mittwoch, 14. Oktober 2026 11:00
An: Birgit Sommer <birgit@stadtwerke-auental.example>
Betreff: AW: Solarpark Auental, Umbau der Schaltanlage

Sehr geehrte Frau Sommer,

zu 1: 20 kV.
Zu 2: Wie lange die Schaltanlage während des Umbaus außer Betrieb bleibt, stimme ich gerade mit der Montagefirma ab. Ich melde mich dazu.

Mit freundlichen Grüßen
Tom Falk

Von: Birgit Sommer <birgit@stadtwerke-auental.example>
Gesendet: Montag, 12. Oktober 2026 11:00
An: Tom Falk <tom@firm.example>
Betreff: Solarpark Auental, Umbau der Schaltanlage

Sehr geehrter Herr Falk,

für unsere Planung im nächsten Jahr fehlen uns noch zwei Angaben:

1. Auf welcher Spannungsebene speist der Solarpark Auental ein?
2. Wie lange bleibt die Schaltanlage während des Umbaus außer Betrieb?

Mit freundlichen Grüßen
Birgit Sommer
Stadtwerke Auental

Diese E-Mail enthält vertrauliche Informationen. Sollten Sie nicht der richtige Adressat sein, löschen Sie bitte diese Nachricht.`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Auf welcher Spannungsebene speist der Solarpark Auental ein?', status: 'answered' },
      { emailNumber: 1, quote: 'Wie lange bleibt die Schaltanlage während des Umbaus außer Betrieb?' },
    ],
  ),
  makeCase(
    'e004',
    'holding-reply',
    'Lease for the turbine plot',
    [
      {
        day: '2026-10-01',
        from: owen,
        to: [jana],
        body: `Hello Jana,

the papers arrived, thank you. I read them twice with my brother. Is my barn track covered by the rent in the lease, or do I get paid for it separately?

Owen Pritchard`,
      },
      {
        day: '2026-10-02',
        from: jana,
        to: [owen],
        body: `Hello Owen,

thanks for reading it so carefully. I will look at the clause about the track and write to you next week.

Jana Weiss

On Thu, 1 Oct 2026 at 11:00, Owen Pritchard <owen@pritchard-dairy.example> wrote:

Hello Jana,

the papers arrived, thank you. I read them twice with my brother. Is my barn track covered by the rent in the lease, or do I get paid for it separately?

Owen Pritchard`,
      },
      {
        day: '2026-10-23',
        from: owen,
        to: [jana],
        cc: [mia],
        body: `Hello Jana,

three weeks have gone by and my brother keeps asking. Is there separate money for the barn track, or is it already in the rent?

Owen Pritchard

On Fri, 2 Oct 2026 at 11:00, Jana Weiss <jana@firm.example> wrote:

Hello Owen,

thanks for reading it so carefully. I will look at the clause about the track and write to you next week.

Jana Weiss

On Thu, 1 Oct 2026 at 11:00, Owen Pritchard <owen@pritchard-dairy.example> wrote:

Hello Jana,

the papers arrived, thank you. I read them twice with my brother. Is my barn track covered by the rent in the lease, or do I get paid for it separately?

Owen Pritchard`,
      },
      {
        day: '2026-10-26',
        from: jana,
        to: [owen],
        cc: [mia],
        body: `Hello Owen,

I am sorry for the silence. You asked whether the barn track is covered by the rent or paid separately, and I have not forgotten it. Our lawyer has the lease on her desk and I am pushing her.

Jana Weiss

On Fri, 23 Oct 2026 at 11:00, Owen Pritchard <owen@pritchard-dairy.example> wrote:

Hello Jana,

three weeks have gone by and my brother keeps asking. Is there separate money for the barn track, or is it already in the rent?

Owen Pritchard

On Fri, 2 Oct 2026 at 11:00, Jana Weiss <jana@firm.example> wrote:

Hello Owen,

thanks for reading it so carefully. I will look at the clause about the track and write to you next week.

Jana Weiss

On Thu, 1 Oct 2026 at 11:00, Owen Pritchard <owen@pritchard-dairy.example> wrote:

Hello Jana,

the papers arrived, thank you. I read them twice with my brother. Is my barn track covered by the rent in the lease, or do I get paid for it separately?

Owen Pritchard`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'Is my barn track covered by the rent in the lease, or do I get paid for it separately?',
      },
    ],
  ),
  makeCase(
    'e005',
    'german',
    'Ombrières du parking',
    [
      {
        day: '2026-11-02',
        from: camille,
        to: [mia],
        body: `Bonjour Mia,

la mairie nous a appelés ce matin au sujet du parking. Quelle puissance de raccordement avez-vous retenue pour les ombrières ?

Bien cordialement,
Camille Perrin
Soleil des Coteaux`,
      },
      {
        day: '2026-11-03',
        from: mia,
        to: [camille],
        body: `Bonjour Camille,

merci pour votre message. Vous souhaitez savoir quelle puissance de raccordement nous avons retenue pour les ombrières. Je me renseigne auprès de notre ingénieure et je reviens vers vous.

Bien cordialement,
Mia Berg

Le lun. 2 nov. 2026 à 10:00, Camille Perrin <camille@soleil-coteaux.example> a écrit :

Bonjour Mia,

la mairie nous a appelés ce matin au sujet du parking. Quelle puissance de raccordement avez-vous retenue pour les ombrières ?

Bien cordialement,
Camille Perrin
Soleil des Coteaux`,
      },
    ],
    [{ emailNumber: 1, quote: 'Quelle puissance de raccordement avez-vous retenue pour les ombrières ?' }],
  ),
  makeCase(
    'e006',
    'answered',
    'Windmolen aan de Oosterdijk',
    [
      {
        day: '2026-09-28',
        from: marlies,
        to: [tom],
        body: `Dag Tom,

morgenavond zit ik met de dijkbewoners om tafel. Hoe hoog boven de dijk draait de onderkant van de rotor? En moet de dijk dicht voor fietsers tijdens het hijsen?

Groet,
Marlies Koning
Coöperatie Polderwind`,
      },
      {
        day: '2026-09-29',
        from: tom,
        to: [marlies],
        body: `Dag Marlies,

36 meter, en nee, de fietsers kunnen er gewoon langs. De kraan staat aan de landzijde.

Groet,
Tom

Van: Marlies Koning <marlies@polderwind.example>
Verzonden: maandag 28 september 2026 11:00
Aan: Tom Falk <tom@firm.example>
Onderwerp: Windmolen aan de Oosterdijk

Dag Tom,

morgenavond zit ik met de dijkbewoners om tafel. Hoe hoog boven de dijk draait de onderkant van de rotor? En moet de dijk dicht voor fietsers tijdens het hijsen?

Groet,
Marlies Koning
Coöperatie Polderwind`,
      },
      {
        day: '2026-09-30',
        from: marlies,
        to: [tom],
        body: `Dag Tom,

het was een rustige avond, en die 36 meter viel iedereen mee. Bedankt!

Groet,
Marlies Koning
Coöperatie Polderwind

Van: Tom Falk <tom@firm.example>
Verzonden: dinsdag 29 september 2026 11:00
Aan: Marlies Koning <marlies@polderwind.example>
Onderwerp: RE: Windmolen aan de Oosterdijk

Dag Marlies,

36 meter, en nee, de fietsers kunnen er gewoon langs. De kraan staat aan de landzijde.

Groet,
Tom

Van: Marlies Koning <marlies@polderwind.example>
Verzonden: maandag 28 september 2026 11:00
Aan: Tom Falk <tom@firm.example>
Onderwerp: Windmolen aan de Oosterdijk

Dag Tom,

morgenavond zit ik met de dijkbewoners om tafel. Hoe hoog boven de dijk draait de onderkant van de rotor? En moet de dijk dicht voor fietsers tijdens het hijsen?

Groet,
Marlies Koning
Coöperatie Polderwind`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Hoe hoog boven de dijk draait de onderkant van de rotor?', status: 'answered' },
      { emailNumber: 1, quote: 'En moet de dijk dicht voor fietsers tijdens het hijsen?', status: 'answered' },
    ],
  ),
  makeCase(
    'e007',
    'direct',
    'Term sheet, Kestrel Ridge',
    [
      {
        day: '2026-11-09',
        from: priya,
        to: [mia],
        body: `Dear Mia,

I am filling in the last lines of the term sheet. What is the lowest debt service cover ratio in your base case, and in which year does it occur?

Kind regards
Priya Nair
Meridian Lending

Meridian Lending is authorised and regulated by the financial supervisor. This message is not an offer to lend.`,
      },
      {
        day: '2026-11-10',
        from: mia,
        to: [priya],
        body: `Dear Priya,

1.24, in year eleven.

Kind regards
Mia Berg

From: Priya Nair <priya@meridian-lending.example>
Sent: Monday, 9 November 2026 10:00
To: Mia Berg <mia@firm.example>
Subject: Term sheet, Kestrel Ridge

Dear Mia,

I am filling in the last lines of the term sheet. What is the lowest debt service cover ratio in your base case, and in which year does it occur?

Kind regards
Priya Nair
Meridian Lending

Meridian Lending is authorised and regulated by the financial supervisor. This message is not an offer to lend.`,
      },
      {
        day: '2026-11-12',
        from: priya,
        to: [mia],
        body: `Dear Mia,

1.24 is comfortable for us, thank you. Which party will hold the maintenance reserve account?

Kind regards
Priya Nair
Meridian Lending

Meridian Lending is authorised and regulated by the financial supervisor. This message is not an offer to lend.

From: Mia Berg <mia@firm.example>
Sent: Tuesday, 10 November 2026 10:00
To: Priya Nair <priya@meridian-lending.example>
Subject: RE: Term sheet, Kestrel Ridge

Dear Priya,

1.24, in year eleven.

Kind regards
Mia Berg

From: Priya Nair <priya@meridian-lending.example>
Sent: Monday, 9 November 2026 10:00
To: Mia Berg <mia@firm.example>
Subject: Term sheet, Kestrel Ridge

Dear Mia,

I am filling in the last lines of the term sheet. What is the lowest debt service cover ratio in your base case, and in which year does it occur?

Kind regards
Priya Nair
Meridian Lending

Meridian Lending is authorised and regulated by the financial supervisor. This message is not an offer to lend.`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'What is the lowest debt service cover ratio in your base case, and in which year does it occur?',
        status: 'answered',
      },
      { emailNumber: 3, quote: 'Which party will hold the maintenance reserve account?' },
    ],
  ),
  makeCase(
    'e008',
    'german',
    'Solarfläche hinter dem Hof',
    [
      {
        day: '2026-10-19',
        from: jonas,
        to: [jana],
        body: `Hallo Frau Weiss,

ich sitze gerade über den Anträgen für das kommende Jahr. Darf ich die Wiese unter den Modulen weiterhin als Grünland für die Agrarförderung melden?

Viele Grüße
Jonas Reuter`,
      },
      {
        day: '2026-10-21',
        from: jana,
        to: [jonas],
        body: `Hallo Herr Reuter,

danke für Ihre Nachricht. Der Zaun um die Wiese wird in der Woche ab dem 9. November gesetzt. Das alte Tor bleibt, wo es ist, und Sie bekommen zwei Schlüssel.

Viele Grüße
Jana Weiss

Am 19.10.2026 um 11:00 schrieb Jonas Reuter <jonas@reuter-agrar.example>:

Hallo Frau Weiss,

ich sitze gerade über den Anträgen für das kommende Jahr. Darf ich die Wiese unter den Modulen weiterhin als Grünland für die Agrarförderung melden?

Viele Grüße
Jonas Reuter`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'Darf ich die Wiese unter den Modulen weiterhin als Grünland für die Agrarförderung melden?',
      },
    ],
  ),
  makeCase(
    'e009',
    'answered',
    'Survey of the island jetty',
    [
      {
        day: '2026-11-16',
        from: samuel,
        to: [tom],
        body: `Dear Tom,

our crew takes the ferry on Sunday. Three points before we pack:

Which coordinate system are the pile positions in?

Who unlocks the harbour gate on the first morning?

Please send us the tide table you use for planning.

The boat, the echo sounder and the spare batteries are booked on our side.

Regards
Samuel Okoro
Okoro Survey`,
      },
      {
        day: '2026-11-17',
        from: tom,
        to: [samuel],
        body: `Hi Samuel,

my answers are in your text below, marked with TF.

Regards
Tom

-----Original Message-----
From: Samuel Okoro
Sent: Monday, 16 November 2026 10:00
To: Tom Falk
Subject: Survey of the island jetty

Dear Tom,

our crew takes the ferry on Sunday. Three points before we pack:

Which coordinate system are the pile positions in?
TF: ETRS89, zone 32.

Who unlocks the harbour gate on the first morning?
TF: The harbour master, from 6:15.

Please send us the tide table you use for planning.
TF: It is attached.

The boat, the echo sounder and the spare batteries are booked on our side.

Regards
Samuel Okoro
Okoro Survey`,
      },
      {
        day: '2026-11-18',
        from: samuel,
        to: [tom],
        body: `Hi Tom,

all received and the tide table opens fine. See you on the island.

Regards
Samuel Okoro
Okoro Survey

-----Original Message-----
From: Tom Falk
Sent: Tuesday, 17 November 2026 10:00
To: Samuel Okoro
Subject: RE: Survey of the island jetty

Hi Samuel,

my answers are in your text below, marked with TF.

Regards
Tom

-----Original Message-----
From: Samuel Okoro
Sent: Monday, 16 November 2026 10:00
To: Tom Falk
Subject: Survey of the island jetty

Dear Tom,

our crew takes the ferry on Sunday. Three points before we pack:

Which coordinate system are the pile positions in?
TF: ETRS89, zone 32.

Who unlocks the harbour gate on the first morning?
TF: The harbour master, from 6:15.

Please send us the tide table you use for planning.
TF: It is attached.

The boat, the echo sounder and the spare batteries are booked on our side.

Regards
Samuel Okoro
Okoro Survey`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Which coordinate system are the pile positions in?', status: 'answered' },
      { emailNumber: 1, quote: 'Who unlocks the harbour gate on the first morning?', status: 'answered' },
      { emailNumber: 1, quote: 'Please send us the tide table you use for planning.', status: 'answered' },
    ],
  ),
  makeCase('e010', 'no-question', 'FW: Old pontoon', [
    {
      day: '2026-10-28',
      from: hanne,
      to: [mia],
      body: `Hi Mia,

this is only for your files. I have already answered him and the matter is settled between the two of us.

Hanne Vester
Vester Marina

-----Original Message-----
From: Lars Bruun
Sent: Tuesday, 27 October 2026 15:12
To: Hanne Vester
Subject: Old pontoon

Hi Hanne,

can I collect the old pontoon next Saturday? Please also tell me what you want for the chains.

Lars Bruun
Bruun Boatyard`,
    },
    {
      day: '2026-10-29',
      from: mia,
      to: [hanne],
      body: `Hi Hanne,

thanks, it is in the project folder.

Mia

-----Original Message-----
From: Hanne Vester
Sent: Wednesday, 28 October 2026 10:00
To: Mia Berg
Subject: FW: Old pontoon

Hi Mia,

this is only for your files. I have already answered him and the matter is settled between the two of us.

Hanne Vester
Vester Marina

-----Original Message-----
From: Lars Bruun
Sent: Tuesday, 27 October 2026 15:12
To: Hanne Vester
Subject: Old pontoon

Hi Hanne,

can I collect the old pontoon next Saturday? Please also tell me what you want for the chains.

Lars Bruun
Bruun Boatyard`,
    },
  ]),
  makeCase(
    'e011',
    'partly-answered',
    'Crédito para Campo Claro',
    [
      {
        day: '2026-11-23',
        from: lucia,
        to: [mia],
        body: `Hola Mia:

el banco nos ha llamado hoy. ¿Qué tipo de interés habéis supuesto a partir del sexto año? ¿Se puede retrasar la firma del crédito hasta finales de enero?

Un saludo,
Lucía Ortega
Campo Claro

Antes de imprimir este mensaje, piensa en el medio ambiente.`,
      },
      {
        day: '2026-11-24',
        from: mia,
        to: [lucia],
        body: `Hola Lucía:

sí, hasta el 29 de enero y sin coste adicional. Lo del tipo de interés a partir del sexto año lo tengo que mirar con nuestro analista.

Un saludo,
Mia

De: Lucía Ortega <lucia@campo-claro.example>
Enviado el: lunes, 23 de noviembre de 2026 10:00
Para: Mia Berg <mia@firm.example>
Asunto: Crédito para Campo Claro

Hola Mia:

el banco nos ha llamado hoy. ¿Qué tipo de interés habéis supuesto a partir del sexto año? ¿Se puede retrasar la firma del crédito hasta finales de enero?

Un saludo,
Lucía Ortega
Campo Claro

Antes de imprimir este mensaje, piensa en el medio ambiente.`,
      },
      {
        day: '2026-11-25',
        from: lucia,
        to: [mia],
        body: `Hola Mia:

qué alivio lo de enero, gracias.

Un saludo,
Lucía Ortega
Campo Claro

Antes de imprimir este mensaje, piensa en el medio ambiente.

De: Mia Berg <mia@firm.example>
Enviado el: martes, 24 de noviembre de 2026 10:00
Para: Lucía Ortega <lucia@campo-claro.example>
Asunto: RE: Crédito para Campo Claro

Hola Lucía:

sí, hasta el 29 de enero y sin coste adicional. Lo del tipo de interés a partir del sexto año lo tengo que mirar con nuestro analista.

Un saludo,
Mia

De: Lucía Ortega <lucia@campo-claro.example>
Enviado el: lunes, 23 de noviembre de 2026 10:00
Para: Mia Berg <mia@firm.example>
Asunto: Crédito para Campo Claro

Hola Mia:

el banco nos ha llamado hoy. ¿Qué tipo de interés habéis supuesto a partir del sexto año? ¿Se puede retrasar la firma del crédito hasta finales de enero?

Un saludo,
Lucía Ortega
Campo Claro

Antes de imprimir este mensaje, piensa en el medio ambiente.`,
      },
    ],
    [
      { emailNumber: 1, quote: '¿Qué tipo de interés habéis supuesto a partir del sexto año?' },
      { emailNumber: 1, quote: '¿Se puede retrasar la firma del crédito hasta finales de enero?', status: 'answered' },
    ],
  ),
  makeCase(
    'e012',
    'answered',
    'Wizyta na farmie',
    [
      {
        day: '2026-11-04',
        from: magdalena,
        to: [jana],
        body: `Dzień dobry,

12 listopada mamy kontrolę w biurze. Czy możemy przełożyć wizytę na farmie na 17 listopada?

Pozdrawiam
Magdalena Wrona
Eko Wrona`,
      },
      {
        day: '2026-11-05',
        from: jana,
        to: [magdalena],
        body: `Dzień dobry Pani Magdaleno,

sprawdzę kalendarz ekipy i dam Pani znać.

Pozdrawiam
Jana Weiss

W dniu 04.11.2026 o 10:00, Magdalena Wrona <magdalena@eko-wrona.example> pisze:

Dzień dobry,

12 listopada mamy kontrolę w biurze. Czy możemy przełożyć wizytę na farmie na 17 listopada?

Pozdrawiam
Magdalena Wrona
Eko Wrona`,
      },
      {
        day: '2026-11-06',
        from: magdalena,
        to: [jana],
        body: `Dziękuję, czekam na wiadomość.

Pozdrawiam
Magdalena Wrona
Eko Wrona

W dniu 05.11.2026 o 10:00, Jana Weiss <jana@firm.example> pisze:

Dzień dobry Pani Magdaleno,

sprawdzę kalendarz ekipy i dam Pani znać.

Pozdrawiam
Jana Weiss

W dniu 04.11.2026 o 10:00, Magdalena Wrona <magdalena@eko-wrona.example> pisze:

Dzień dobry,

12 listopada mamy kontrolę w biurze. Czy możemy przełożyć wizytę na farmie na 17 listopada?

Pozdrawiam
Magdalena Wrona
Eko Wrona`,
      },
      {
        day: '2026-11-09',
        from: jana,
        to: [magdalena],
        body: `Dzień dobry Pani Magdaleno,

tak, 17 listopada nam pasuje. Spotkajmy się o 10:00 przy bramie.

Pozdrawiam
Jana Weiss

W dniu 06.11.2026 o 10:00, Magdalena Wrona <magdalena@eko-wrona.example> pisze:

Dziękuję, czekam na wiadomość.

Pozdrawiam
Magdalena Wrona
Eko Wrona

W dniu 05.11.2026 o 10:00, Jana Weiss <jana@firm.example> pisze:

Dzień dobry Pani Magdaleno,

sprawdzę kalendarz ekipy i dam Pani znać.

Pozdrawiam
Jana Weiss

W dniu 04.11.2026 o 10:00, Magdalena Wrona <magdalena@eko-wrona.example> pisze:

Dzień dobry,

12 listopada mamy kontrolę w biurze. Czy możemy przełożyć wizytę na farmie na 17 listopada?

Pozdrawiam
Magdalena Wrona
Eko Wrona`,
      },
    ],
    [{ emailNumber: 1, quote: 'Czy możemy przełożyć wizytę na farmie na 17 listopada?', status: 'answered' }],
  ),
  makeCase(
    'e013',
    'answered',
    'Beach section',
    [
      {
        day: '2026-09-21',
        from: helga,
        to: [mia],
        body: `Hi Mia,

the bird warden rang me. Will the diggers be off the beach before the terns come back in March?

Helga Thorsen
Thorsen Wind`,
      },
      {
        day: '2026-09-22',
        from: mia,
        to: [helga],
        body: `Hi Helga,

yes, the diggers leave the beach on 20 February at the latest.

Mia Berg

________________________________
From: Helga Thorsen <helga@thorsen-wind.example>
Sent: Monday, 21 September 2026 11:00
To: Mia Berg <mia@firm.example>
Subject: Beach section

Hi Mia,

the bird warden rang me. Will the diggers be off the beach before the terns come back in March?

Helga Thorsen
Thorsen Wind`,
      },
      {
        day: '2026-09-24',
        from: helga,
        to: [mia],
        body: `Hi Mia,

the warden is happy with 20 February. He was curious about the trench as well. Do the power cable and the fibre line have to go under the sand there?

Helga Thorsen
Thorsen Wind

________________________________
From: Mia Berg <mia@firm.example>
Sent: Tuesday, 22 September 2026 11:00
To: Helga Thorsen <helga@thorsen-wind.example>
Subject: Re: Beach section

Hi Helga,

yes, the diggers leave the beach on 20 February at the latest.

Mia Berg

________________________________
From: Helga Thorsen <helga@thorsen-wind.example>
Sent: Monday, 21 September 2026 11:00
To: Mia Berg <mia@firm.example>
Subject: Beach section

Hi Mia,

the bird warden rang me. Will the diggers be off the beach before the terns come back in March?

Helga Thorsen
Thorsen Wind`,
      },
      {
        day: '2026-09-25',
        from: mia,
        to: [helga],
        body: `Yes, both.

Mia Berg

________________________________
From: Helga Thorsen <helga@thorsen-wind.example>
Sent: Thursday, 24 September 2026 11:00
To: Mia Berg <mia@firm.example>
Subject: Re: Beach section

Hi Mia,

the warden is happy with 20 February. He was curious about the trench as well. Do the power cable and the fibre line have to go under the sand there?

Helga Thorsen
Thorsen Wind

________________________________
From: Mia Berg <mia@firm.example>
Sent: Tuesday, 22 September 2026 11:00
To: Helga Thorsen <helga@thorsen-wind.example>
Subject: Re: Beach section

Hi Helga,

yes, the diggers leave the beach on 20 February at the latest.

Mia Berg

________________________________
From: Helga Thorsen <helga@thorsen-wind.example>
Sent: Monday, 21 September 2026 11:00
To: Mia Berg <mia@firm.example>
Subject: Beach section

Hi Mia,

the bird warden rang me. Will the diggers be off the beach before the terns come back in March?

Helga Thorsen
Thorsen Wind`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'Will the diggers be off the beach before the terns come back in March?',
        status: 'answered',
      },
      {
        emailNumber: 3,
        quote: 'Do the power cable and the fibre line have to go under the sand there?',
        status: 'answered',
      },
    ],
  ),
  makeCase(
    'e014',
    'partly-answered',
    'Haul route through the village',
    [
      {
        day: '2026-10-13',
        from: denise,
        to: [mia],
        body: `Dear Ms Berg,

thank you for the leaflets, they went into every letterbox last week. The reaction in the village has been friendly so far, and two families have even offered their yards as a passing place for the first morning.

The parish council would like to hear how close the haul route comes to the war memorial. The stone was cleaned and reset only last year, and the mason who did the work is a member of the council.

Yours sincerely
Denise Walcott
Clerk to the Parish Council`,
      },
      {
        day: '2026-10-15',
        from: mia,
        to: [denise],
        body: `Dear Ms Walcott,

thank you, that is lovely to read. I will ask the haulier for the drawing with the war memorial on it and then write to you.

Kind regards
Mia Berg

From: Denise Walcott <denise@parish-council.example>
Sent: Tuesday, 13 October 2026 11:00
To: Mia Berg <mia@firm.example>
Subject: Haul route through the village

Dear Ms Berg,

thank you for the leaflets, they went into every letterbox last week. The reaction in the village has been friendly so far, and two families have even offered their yards as a passing place for the first morning.

The parish council would like to hear how close the haul route comes to the war memorial. The stone was cleaned and reset only last year, and the mason who did the work is a member of the council.

Yours sincerely
Denise Walcott
Clerk to the Parish Council`,
      },
      {
        day: '2026-10-20',
        from: denise,
        to: [mia],
        body: `Dear Ms Berg,

one more thing came up at last night's meeting. Could the lorries stay away from the village during the remembrance service on 8 November?

Yours sincerely
Denise Walcott
Clerk to the Parish Council

From: Mia Berg <mia@firm.example>
Sent: Thursday, 15 October 2026 11:00
To: Denise Walcott <denise@parish-council.example>
Subject: RE: Haul route through the village

Dear Ms Walcott,

thank you, that is lovely to read. I will ask the haulier for the drawing with the war memorial on it and then write to you.

Kind regards
Mia Berg

From: Denise Walcott <denise@parish-council.example>
Sent: Tuesday, 13 October 2026 11:00
To: Mia Berg <mia@firm.example>
Subject: Haul route through the village

Dear Ms Berg,

thank you for the leaflets, they went into every letterbox last week. The reaction in the village has been friendly so far, and two families have even offered their yards as a passing place for the first morning.

The parish council would like to hear how close the haul route comes to the war memorial. The stone was cleaned and reset only last year, and the mason who did the work is a member of the council.

Yours sincerely
Denise Walcott
Clerk to the Parish Council`,
      },
      {
        day: '2026-10-21',
        from: mia,
        to: [denise],
        body: `Dear Ms Walcott,

of course. No lorries will pass through the village on 8 November, so the service at the war memorial will be quiet. The haulier has confirmed it.

Kind regards
Mia Berg

From: Denise Walcott <denise@parish-council.example>
Sent: Tuesday, 20 October 2026 11:00
To: Mia Berg <mia@firm.example>
Subject: RE: Haul route through the village

Dear Ms Berg,

one more thing came up at last night's meeting. Could the lorries stay away from the village during the remembrance service on 8 November?

Yours sincerely
Denise Walcott
Clerk to the Parish Council

From: Mia Berg <mia@firm.example>
Sent: Thursday, 15 October 2026 11:00
To: Denise Walcott <denise@parish-council.example>
Subject: RE: Haul route through the village

Dear Ms Walcott,

thank you, that is lovely to read. I will ask the haulier for the drawing with the war memorial on it and then write to you.

Kind regards
Mia Berg

From: Denise Walcott <denise@parish-council.example>
Sent: Tuesday, 13 October 2026 11:00
To: Mia Berg <mia@firm.example>
Subject: Haul route through the village

Dear Ms Berg,

thank you for the leaflets, they went into every letterbox last week. The reaction in the village has been friendly so far, and two families have even offered their yards as a passing place for the first morning.

The parish council would like to hear how close the haul route comes to the war memorial. The stone was cleaned and reset only last year, and the mason who did the work is a member of the council.

Yours sincerely
Denise Walcott
Clerk to the Parish Council`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'The parish council would like to hear how close the haul route comes to the war memorial.',
      },
      {
        emailNumber: 3,
        quote: 'Could the lorries stay away from the village during the remembrance service on 8 November?',
        status: 'answered',
      },
    ],
  ),
  makeCase(
    'e015',
    'no-question-mark',
    'Netzanschluss Südtal, Schutzkonzept',
    [
      {
        day: '2026-11-17',
        from: gregor,
        to: [tom],
        body: `Guten Tag Herr Falk,

bitte nennen Sie uns den Hersteller der Schutzrelais.

Mit freundlichen Grüßen
Gregor Lutz
Netz Südtal

Sitz der Gesellschaft: Südtal. Bitte prüfen Sie der Umwelt zuliebe, ob diese Mail ausgedruckt werden muss.`,
      },
      {
        day: '2026-11-18',
        from: tom,
        to: [gregor],
        body: `Guten Tag Herr Lutz,

die Schutzrelais kommen von der Firma Relko.

Mit freundlichen Grüßen
Tom Falk

-----Ursprüngliche Nachricht-----
Von: Gregor Lutz
Gesendet: Dienstag, 17. November 2026 10:00
An: Tom Falk
Betreff: Netzanschluss Südtal, Schutzkonzept

Guten Tag Herr Falk,

bitte nennen Sie uns den Hersteller der Schutzrelais.

Mit freundlichen Grüßen
Gregor Lutz
Netz Südtal

Sitz der Gesellschaft: Südtal. Bitte prüfen Sie der Umwelt zuliebe, ob diese Mail ausgedruckt werden muss.`,
      },
      {
        day: '2026-11-20',
        from: gregor,
        to: [tom],
        body: `Guten Tag Herr Falk,

danke, der Hersteller ist vermerkt. Für den nächsten Schritt brauche ich von Ihnen noch den größten Erdschlussstrom der Anlage.

Mit freundlichen Grüßen
Gregor Lutz
Netz Südtal

Sitz der Gesellschaft: Südtal. Bitte prüfen Sie der Umwelt zuliebe, ob diese Mail ausgedruckt werden muss.

-----Ursprüngliche Nachricht-----
Von: Tom Falk
Gesendet: Mittwoch, 18. November 2026 10:00
An: Gregor Lutz
Betreff: AW: Netzanschluss Südtal, Schutzkonzept

Guten Tag Herr Lutz,

die Schutzrelais kommen von der Firma Relko.

Mit freundlichen Grüßen
Tom Falk

-----Ursprüngliche Nachricht-----
Von: Gregor Lutz
Gesendet: Dienstag, 17. November 2026 10:00
An: Tom Falk
Betreff: Netzanschluss Südtal, Schutzkonzept

Guten Tag Herr Falk,

bitte nennen Sie uns den Hersteller der Schutzrelais.

Mit freundlichen Grüßen
Gregor Lutz
Netz Südtal

Sitz der Gesellschaft: Südtal. Bitte prüfen Sie der Umwelt zuliebe, ob diese Mail ausgedruckt werden muss.`,
      },
    ],
    [
      { emailNumber: 1, quote: 'bitte nennen Sie uns den Hersteller der Schutzrelais.', status: 'answered' },
      {
        emailNumber: 3,
        quote: 'Für den nächsten Schritt brauche ich von Ihnen noch den größten Erdschlussstrom der Anlage.',
      },
    ],
  ),
  makeCase(
    'e016',
    'answered',
    'Low loaders',
    [
      {
        day: '2026-12-01',
        from: imran,
        to: [tom],
        body: `Hi Tom,

the ferry is late and we arrive on Friday night. Can we leave two low loaders on your compound until Monday?

Imran Shah
Shah Haulage`,
      },
      {
        day: '2026-12-02',
        from: tom,
        to: [imran],
        body: `Hi Imran,

I have to ask the landowner about the two low loaders first. Give me until tomorrow.

Tom Falk

Von: Imran Shah <imran@shah-haulage.example>
Gesendet: Dienstag, 1. Dezember 2026 10:00
An: Tom Falk <tom@firm.example>
Betreff: Low loaders

Hi Tom,

the ferry is late and we arrive on Friday night. Can we leave two low loaders on your compound until Monday?

Imran Shah
Shah Haulage`,
      },
      {
        day: '2026-12-03',
        from: imran,
        to: [tom],
        body: `Hi Tom,

no need any more, the port lets us keep them there until Monday.

Imran Shah
Shah Haulage

From: Tom Falk <tom@firm.example>
Sent: Wednesday, 2 December 2026 10:00
To: Imran Shah <imran@shah-haulage.example>
Subject: RE: Low loaders

Hi Imran,

I have to ask the landowner about the two low loaders first. Give me until tomorrow.

Tom Falk

Von: Imran Shah <imran@shah-haulage.example>
Gesendet: Dienstag, 1. Dezember 2026 10:00
An: Tom Falk <tom@firm.example>
Betreff: Low loaders

Hi Tom,

the ferry is late and we arrive on Friday night. Can we leave two low loaders on your compound until Monday?

Imran Shah
Shah Haulage`,
      },
      {
        day: '2026-12-04',
        from: tom,
        to: [imran],
        body: `Understood, then I will leave the landowner in peace.

Tom Falk

Von: Imran Shah <imran@shah-haulage.example>
Gesendet: Donnerstag, 3. Dezember 2026 10:00
An: Tom Falk <tom@firm.example>
Betreff: AW: Low loaders

Hi Tom,

no need any more, the port lets us keep them there until Monday.

Imran Shah
Shah Haulage

From: Tom Falk <tom@firm.example>
Sent: Wednesday, 2 December 2026 10:00
To: Imran Shah <imran@shah-haulage.example>
Subject: RE: Low loaders

Hi Imran,

I have to ask the landowner about the two low loaders first. Give me until tomorrow.

Tom Falk

Von: Imran Shah <imran@shah-haulage.example>
Gesendet: Dienstag, 1. Dezember 2026 10:00
An: Tom Falk <tom@firm.example>
Betreff: Low loaders

Hi Tom,

the ferry is late and we arrive on Friday night. Can we leave two low loaders on your compound until Monday?

Imran Shah
Shah Haulage`,
      },
    ],
    [{ emailNumber: 1, quote: 'Can we leave two low loaders on your compound until Monday?', status: 'answered' }],
  ),
  makeCase(
    'e017',
    'holding-reply',
    'Omgevingsvergunning IJsselhoek',
    [
      {
        day: '2026-11-10',
        from: wouter,
        to: [jana],
        body: `Geachte mevrouw Weiss,

wij hebben uw aanvraag in goede orde ontvangen. Wij ontvangen graag van u een toelichting op de afstand tussen het inkoopstation en de sloot.

Met vriendelijke groet,
Wouter Smit
Gemeente IJsselhoek

Aan dit bericht kunnen geen rechten worden ontleend.`,
      },
      {
        day: '2026-11-12',
        from: jana,
        to: [wouter],
        body: `Geachte heer Smit,

dank voor uw bericht. De toelichting op de afstand tussen het inkoopstation en de sloot is in voorbereiding, onze tekenaar is er volgende week weer.

Met vriendelijke groet,
Jana Weiss

Op di 10 nov 2026 om 10:00 schreef Wouter Smit <wouter@gemeente-ijsselhoek.example>:

Geachte mevrouw Weiss,

wij hebben uw aanvraag in goede orde ontvangen. Wij ontvangen graag van u een toelichting op de afstand tussen het inkoopstation en de sloot.

Met vriendelijke groet,
Wouter Smit
Gemeente IJsselhoek

Aan dit bericht kunnen geen rechten worden ontleend.`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'Wij ontvangen graag van u een toelichting op de afstand tussen het inkoopstation en de sloot.',
      },
    ],
  ),
  makeCase(
    'e018',
    'answered',
    'Bail emphytéotique, parcelle des Ormes',
    [
      {
        day: '2026-10-05',
        from: bastien,
        to: [mia],
        body: `Madame,

je relis le projet de bail pour la parcelle des Ormes. Le loyer est-il indexé chaque année ? À quelle date le bail prend-il fin ?

Cordialement,
Bastien Roche
Avocat

Ce message est couvert par le secret professionnel.`,
      },
      {
        day: '2026-10-06',
        from: mia,
        to: [bastien],
        body: `Maître,

oui, de 1,8 %. Le 31 mars 2056.

Cordialement,
Mia Berg

-----Message d'origine-----
De : Bastien Roche <bastien@roche-avocats.example>
Envoyé : lundi 5 octobre 2026 11:00
À : Mia Berg <mia@firm.example>
Objet : Bail emphytéotique, parcelle des Ormes

Madame,

je relis le projet de bail pour la parcelle des Ormes. Le loyer est-il indexé chaque année ? À quelle date le bail prend-il fin ?

Cordialement,
Bastien Roche
Avocat

Ce message est couvert par le secret professionnel.`,
      },
      {
        day: '2026-10-08',
        from: bastien,
        to: [mia],
        body: `Madame,

je vous remercie, ma relecture est terminée et je n'ai pas d'autre remarque.

Cordialement,
Bastien Roche
Avocat

Ce message est couvert par le secret professionnel.

-----Message d'origine-----
De : Mia Berg <mia@firm.example>
Envoyé : mardi 6 octobre 2026 11:00
À : Bastien Roche <bastien@roche-avocats.example>
Objet : RE: Bail emphytéotique, parcelle des Ormes

Maître,

oui, de 1,8 %. Le 31 mars 2056.

Cordialement,
Mia Berg

-----Message d'origine-----
De : Bastien Roche <bastien@roche-avocats.example>
Envoyé : lundi 5 octobre 2026 11:00
À : Mia Berg <mia@firm.example>
Objet : Bail emphytéotique, parcelle des Ormes

Madame,

je relis le projet de bail pour la parcelle des Ormes. Le loyer est-il indexé chaque année ? À quelle date le bail prend-il fin ?

Cordialement,
Bastien Roche
Avocat

Ce message est couvert par le secret professionnel.`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Le loyer est-il indexé chaque année ?', status: 'answered' },
      { emailNumber: 1, quote: 'À quelle date le bail prend-il fin ?', status: 'answered' },
    ],
  ),
  makeCase(
    'e019',
    'holding-reply',
    'Wind yield, view of the pension fund',
    [
      {
        day: '2026-11-24',
        from: leonie,
        to: [jana],
        body: `Dear Jana,

I have now read the yield report from cover to cover. It is well written, and the comparison with the three older masts helped me a lot. My colleagues are less used to wind projects, so I expect a lively discussion.

One point is not in the report. How many weak wind years in a row can the project survive before the investors have to add money?

With kind regards
Leonie Marsh
Marsh Pension Fund

The information in this email is intended only for the person named above. Views expressed here are not necessarily those of the fund. Emails are scanned for viruses.`,
      },
      {
        day: '2026-11-26',
        from: jana,
        to: [leonie],
        body: `Dear Leonie,

thank you for the kind words. To say how many weak wind years in a row the project can survive, I want to run the model again with the lowest years of the record. That will take me a little while.

Kind regards
Jana Weiss
Firm for Renewable Energy

This message may contain confidential information.

From: Leonie Marsh <leonie@marsh-pension.example>
Sent: Tuesday, 24 November 2026 10:00
To: Jana Weiss <jana@firm.example>
Subject: Wind yield, view of the pension fund

Dear Jana,

I have now read the yield report from cover to cover. It is well written, and the comparison with the three older masts helped me a lot. My colleagues are less used to wind projects, so I expect a lively discussion.

One point is not in the report. How many weak wind years in a row can the project survive before the investors have to add money?

With kind regards
Leonie Marsh
Marsh Pension Fund

The information in this email is intended only for the person named above. Views expressed here are not necessarily those of the fund. Emails are scanned for viruses.`,
      },
      {
        day: '2026-12-01',
        from: leonie,
        to: [jana],
        body: `Dear Jana,

for your planning: our committee has moved from 9 to 16 December.

With kind regards
Leonie Marsh
Marsh Pension Fund

The information in this email is intended only for the person named above. Views expressed here are not necessarily those of the fund. Emails are scanned for viruses.

From: Jana Weiss <jana@firm.example>
Sent: Thursday, 26 November 2026 10:00
To: Leonie Marsh <leonie@marsh-pension.example>
Subject: RE: Wind yield, view of the pension fund

Dear Leonie,

thank you for the kind words. To say how many weak wind years in a row the project can survive, I want to run the model again with the lowest years of the record. That will take me a little while.

Kind regards
Jana Weiss
Firm for Renewable Energy

This message may contain confidential information.

From: Leonie Marsh <leonie@marsh-pension.example>
Sent: Tuesday, 24 November 2026 10:00
To: Jana Weiss <jana@firm.example>
Subject: Wind yield, view of the pension fund

Dear Jana,

I have now read the yield report from cover to cover. It is well written, and the comparison with the three older masts helped me a lot. My colleagues are less used to wind projects, so I expect a lively discussion.

One point is not in the report. How many weak wind years in a row can the project survive before the investors have to add money?

With kind regards
Leonie Marsh
Marsh Pension Fund

The information in this email is intended only for the person named above. Views expressed here are not necessarily those of the fund. Emails are scanned for viruses.`,
      },
      {
        day: '2026-12-02',
        from: jana,
        to: [leonie],
        body: `Dear Leonie,

thank you, 16 December is in my calendar. The model run with the weak wind years is still in progress.

Kind regards
Jana Weiss
Firm for Renewable Energy

This message may contain confidential information.

From: Leonie Marsh <leonie@marsh-pension.example>
Sent: Tuesday, 1 December 2026 10:00
To: Jana Weiss <jana@firm.example>
Subject: RE: Wind yield, view of the pension fund

Dear Jana,

for your planning: our committee has moved from 9 to 16 December.

With kind regards
Leonie Marsh
Marsh Pension Fund

The information in this email is intended only for the person named above. Views expressed here are not necessarily those of the fund. Emails are scanned for viruses.

From: Jana Weiss <jana@firm.example>
Sent: Thursday, 26 November 2026 10:00
To: Leonie Marsh <leonie@marsh-pension.example>
Subject: RE: Wind yield, view of the pension fund

Dear Leonie,

thank you for the kind words. To say how many weak wind years in a row the project can survive, I want to run the model again with the lowest years of the record. That will take me a little while.

Kind regards
Jana Weiss
Firm for Renewable Energy

This message may contain confidential information.

From: Leonie Marsh <leonie@marsh-pension.example>
Sent: Tuesday, 24 November 2026 10:00
To: Jana Weiss <jana@firm.example>
Subject: Wind yield, view of the pension fund

Dear Jana,

I have now read the yield report from cover to cover. It is well written, and the comparison with the three older masts helped me a lot. My colleagues are less used to wind projects, so I expect a lively discussion.

One point is not in the report. How many weak wind years in a row can the project survive before the investors have to add money?

With kind regards
Leonie Marsh
Marsh Pension Fund

The information in this email is intended only for the person named above. Views expressed here are not necessarily those of the fund. Emails are scanned for viruses.`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'How many weak wind years in a row can the project survive before the investors have to add money?',
      },
    ],
  ),
  makeCase(
    'e020',
    'partly-answered',
    'Licencia de obra, parcela sur',
    [
      {
        day: '2026-10-20',
        from: andres,
        to: [tom],
        body: `Buenos días, Tom:

el jueves voy al ayuntamiento con la carpeta. ¿Podéis enviarnos el estudio de inundabilidad de la parcela sur? ¿Quién firma la solicitud de la licencia por vuestra parte?

Saludos,
Andrés Vidal
Vidal Energía`,
      },
      {
        day: '2026-10-21',
        from: tom,
        to: [andres],
        body: `Buenos días, Andrés:

la solicitud la firma Mia Berg. El estudio de inundabilidad de la parcela sur lo está revisando todavía nuestra hidróloga, os lo mando cuando termine.

Saludos,
Tom

El mar, 20 oct 2026 a las 11:00, Andrés Vidal (<andres@vidal-energia.example>) escribió:

Buenos días, Tom:

el jueves voy al ayuntamiento con la carpeta. ¿Podéis enviarnos el estudio de inundabilidad de la parcela sur? ¿Quién firma la solicitud de la licencia por vuestra parte?

Saludos,
Andrés Vidal
Vidal Energía`,
      },
      {
        day: '2026-10-23',
        from: andres,
        to: [tom],
        body: `Buenos días, Tom:

perfecto, he puesto el nombre de Mia en el formulario. En el ayuntamiento fueron muy amables.

Saludos,
Andrés Vidal
Vidal Energía

El mié, 21 oct 2026 a las 11:00, Tom Falk (<tom@firm.example>) escribió:

Buenos días, Andrés:

la solicitud la firma Mia Berg. El estudio de inundabilidad de la parcela sur lo está revisando todavía nuestra hidróloga, os lo mando cuando termine.

Saludos,
Tom

El mar, 20 oct 2026 a las 11:00, Andrés Vidal (<andres@vidal-energia.example>) escribió:

Buenos días, Tom:

el jueves voy al ayuntamiento con la carpeta. ¿Podéis enviarnos el estudio de inundabilidad de la parcela sur? ¿Quién firma la solicitud de la licencia por vuestra parte?

Saludos,
Andrés Vidal
Vidal Energía`,
      },
    ],
    [
      { emailNumber: 1, quote: '¿Podéis enviarnos el estudio de inundabilidad de la parcela sur?' },
      { emailNumber: 1, quote: '¿Quién firma la solicitud de la licencia por vuestra parte?', status: 'answered' },
    ],
  ),
  makeCase('e021', 'no-question', 'Pachtvertrag Altmoor', [
    {
      day: '2026-11-11',
      from: judith,
      to: [mia],
      body: `Liebe Frau Berg,

nur zu Ihrer Information: Der Kirchenvorstand hat dem Pachtvertrag gestern Abend zugestimmt. Das unterschriebene Original ist heute mit der Post an Sie gegangen.

Herzliche Grüße
Judith Ahrens
Kirchengemeinde Altmoor`,
    },
    {
      day: '2026-11-12',
      from: mia,
      to: [judith],
      body: `Liebe Frau Ahrens,

das freut mich sehr. Auf welches Konto sollen wir die Pacht überweisen? Bitte nennen Sie mir auch den Namen des Kontoinhabers.

Herzliche Grüße
Mia Berg

Von: Judith Ahrens <judith@kirche-altmoor.example>
Gesendet: Mittwoch, 11. November 2026 10:00
An: Mia Berg <mia@firm.example>
Betreff: Pachtvertrag Altmoor

Liebe Frau Berg,

nur zu Ihrer Information: Der Kirchenvorstand hat dem Pachtvertrag gestern Abend zugestimmt. Das unterschriebene Original ist heute mit der Post an Sie gegangen.

Herzliche Grüße
Judith Ahrens
Kirchengemeinde Altmoor`,
    },
    {
      day: '2026-11-13',
      from: judith,
      to: [mia],
      body: `Liebe Frau Berg,

beides steht auf der letzten Seite des Vertrags, den Sie in den nächsten Tagen erhalten.

Herzliche Grüße
Judith Ahrens
Kirchengemeinde Altmoor

Von: Mia Berg <mia@firm.example>
Gesendet: Donnerstag, 12. November 2026 10:00
An: Judith Ahrens <judith@kirche-altmoor.example>
Betreff: AW: Pachtvertrag Altmoor

Liebe Frau Ahrens,

das freut mich sehr. Auf welches Konto sollen wir die Pacht überweisen? Bitte nennen Sie mir auch den Namen des Kontoinhabers.

Herzliche Grüße
Mia Berg

Von: Judith Ahrens <judith@kirche-altmoor.example>
Gesendet: Mittwoch, 11. November 2026 10:00
An: Mia Berg <mia@firm.example>
Betreff: Pachtvertrag Altmoor

Liebe Frau Berg,

nur zu Ihrer Information: Der Kirchenvorstand hat dem Pachtvertrag gestern Abend zugestimmt. Das unterschriebene Original ist heute mit der Post an Sie gegangen.

Herzliche Grüße
Judith Ahrens
Kirchengemeinde Altmoor`,
    },
  ]),
  makeCase(
    'e022',
    'holding-reply',
    'Heat for the greenhouse',
    [
      {
        day: '2026-10-15',
        from: erin,
        to: [tom],
        body: `Hi Tom,

last winter we lost half the basil in one night. Would the biogas boiler still keep glasshouse 2 warm at minus fifteen degrees?

Erin Doyle
Doyle Greenhouses`,
      },
      {
        day: '2026-10-16',
        from: tom,
        to: [erin],
        body: `On Thu, 15 Oct 2026 at 11:00, Erin Doyle <erin@doyle-greenhouses.example> wrote:

Hi Tom,

last winter we lost half the basil in one night. Would the biogas boiler still keep glasshouse 2 warm at minus fifteen degrees?

Erin Doyle
Doyle Greenhouses

Hi Erin,

half the basil, that hurts. I do not have the figure for minus fifteen degrees, so I will ask the maker of the boiler on Monday.

Tom Falk`,
      },
    ],
    [{ emailNumber: 1, quote: 'Would the biogas boiler still keep glasshouse 2 warm at minus fifteen degrees?' }],
  ),
  makeCase(
    'e023',
    'answered',
    'Ladepunkte auf dem Speditionshof',
    [
      {
        day: '2026-12-07',
        from: stefanie,
        to: [tom],
        body: `Hallo Herr Falk,

der Chef will es jetzt genau wissen. Wie viele Ladepunkte schafft unser Trafo, ohne dass wir ihn tauschen? Müssen wir die Ladepunkte beim Netzbetreiber anmelden?

Schöne Grüße
Stefanie Kolb
Spedition Kolb`,
      },
      {
        day: '2026-12-08',
        from: tom,
        to: [jana],
        body: `Hallo Jana,

kannst du Frau Kolb bitte antworten? Ich bin bis Donnerstag auf der Baustelle.

Tom

-----Weitergeleitete Nachricht-----
Von: Stefanie Kolb <stefanie@kolb-spedition.example>
Gesendet: Montag, 7. Dezember 2026 10:00
An: Tom Falk <tom@firm.example>
Betreff: Ladepunkte auf dem Speditionshof

Hallo Herr Falk,

der Chef will es jetzt genau wissen. Wie viele Ladepunkte schafft unser Trafo, ohne dass wir ihn tauschen? Müssen wir die Ladepunkte beim Netzbetreiber anmelden?

Schöne Grüße
Stefanie Kolb
Spedition Kolb`,
      },
      {
        day: '2026-12-09',
        from: jana,
        to: [stefanie],
        cc: [tom],
        body: `Hallo Frau Kolb,

Herr Falk hat mir Ihre Mail weitergegeben. Vierzehn. Und ja, das ist Pflicht, Ihr Elektriker erledigt es für Sie.

Schöne Grüße
Jana Weiss

Von: Tom Falk <tom@firm.example>
Gesendet: Dienstag, 8. Dezember 2026 10:00
An: Jana Weiss <jana@firm.example>
Betreff: AW: Ladepunkte auf dem Speditionshof

Hallo Jana,

kannst du Frau Kolb bitte antworten? Ich bin bis Donnerstag auf der Baustelle.

Tom

-----Weitergeleitete Nachricht-----
Von: Stefanie Kolb <stefanie@kolb-spedition.example>
Gesendet: Montag, 7. Dezember 2026 10:00
An: Tom Falk <tom@firm.example>
Betreff: Ladepunkte auf dem Speditionshof

Hallo Herr Falk,

der Chef will es jetzt genau wissen. Wie viele Ladepunkte schafft unser Trafo, ohne dass wir ihn tauschen? Müssen wir die Ladepunkte beim Netzbetreiber anmelden?

Schöne Grüße
Stefanie Kolb
Spedition Kolb`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'Wie viele Ladepunkte schafft unser Trafo, ohne dass wir ihn tauschen?',
        status: 'answered',
      },
      { emailNumber: 1, quote: 'Müssen wir die Ladepunkte beim Netzbetreiber anmelden?', status: 'answered' },
    ],
  ),
  makeCase(
    'e024',
    'german',
    'Stacja transformatorowa',
    [
      {
        day: '2026-10-07',
        from: tomasz,
        to: [jana],
        body: `Szanowna Pani,

prosimy o podanie numeru działki, na której stanie stacja transformatorowa.

Z poważaniem
Tomasz Gajda
Starostwo Powiatowe w Leśnej`,
      },
      {
        day: '2026-10-08',
        from: jana,
        to: [tomasz],
        body: `Szanowny Panie,

to działka nr 118/4.

Z poważaniem
Jana Weiss

Od: Tomasz Gajda <tomasz@powiat-lesna.example>
Wysłano: środa, 7 października 2026 11:00
Do: Jana Weiss <jana@firm.example>
Temat: Stacja transformatorowa

Szanowna Pani,

prosimy o podanie numeru działki, na której stanie stacja transformatorowa.

Z poważaniem
Tomasz Gajda
Starostwo Powiatowe w Leśnej`,
      },
      {
        day: '2026-10-13',
        from: tomasz,
        to: [jana],
        body: `Szanowna Pani,

dziękuję, numer działki wpisałem do wniosku. Czy droga do stacji będzie utwardzona jeszcze przed zimą?

Z poważaniem
Tomasz Gajda
Starostwo Powiatowe w Leśnej

Od: Jana Weiss <jana@firm.example>
Wysłano: czwartek, 8 października 2026 11:00
Do: Tomasz Gajda <tomasz@powiat-lesna.example>
Temat: ODP: Stacja transformatorowa

Szanowny Panie,

to działka nr 118/4.

Z poważaniem
Jana Weiss

Od: Tomasz Gajda <tomasz@powiat-lesna.example>
Wysłano: środa, 7 października 2026 11:00
Do: Jana Weiss <jana@firm.example>
Temat: Stacja transformatorowa

Szanowna Pani,

prosimy o podanie numeru działki, na której stanie stacja transformatorowa.

Z poważaniem
Tomasz Gajda
Starostwo Powiatowe w Leśnej`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'prosimy o podanie numeru działki, na której stanie stacja transformatorowa.',
        status: 'answered',
      },
      { emailNumber: 3, quote: 'Czy droga do stacji będzie utwardzona jeszcze przed zimą?' },
    ],
  ),
  makeCase(
    'e025',
    'partly-answered',
    'Panels over the orchard',
    [
      {
        day: '2026-12-14',
        from: hugh,
        to: [mia],
        body: `Mia,

two things are on my mind while I prune. Will the late apples still ripen under the panels? And for how many days will the tractor lane be blocked while the posts go in?

Hugh Lambert
Lambert Orchards`,
      },
      {
        day: '2026-12-15',
        from: mia,
        to: [hugh],
        body: `Hi Hugh,

the tractor lane will be blocked for nine days, starting on 11 January. As for the late apples under the panels, our agronomist is still working on her figures, and I will pass them on.

Mia Berg

-----Original Message-----
From: Hugh Lambert
Sent: Monday, 14 December 2026 10:00
To: Mia Berg
Subject: Panels over the orchard

Mia,

two things are on my mind while I prune. Will the late apples still ripen under the panels? And for how many days will the tractor lane be blocked while the posts go in?

Hugh Lambert
Lambert Orchards`,
      },
      {
        day: '2026-12-16',
        from: hugh,
        to: [mia],
        body: `Mia,

nine days I can live with, I will take the long way round.

Hugh Lambert
Lambert Orchards

-----Original Message-----
From: Mia Berg
Sent: Tuesday, 15 December 2026 10:00
To: Hugh Lambert
Subject: RE: Panels over the orchard

Hi Hugh,

the tractor lane will be blocked for nine days, starting on 11 January. As for the late apples under the panels, our agronomist is still working on her figures, and I will pass them on.

Mia Berg

-----Original Message-----
From: Hugh Lambert
Sent: Monday, 14 December 2026 10:00
To: Mia Berg
Subject: Panels over the orchard

Mia,

two things are on my mind while I prune. Will the late apples still ripen under the panels? And for how many days will the tractor lane be blocked while the posts go in?

Hugh Lambert
Lambert Orchards`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Will the late apples still ripen under the panels?' },
      {
        emailNumber: 1,
        quote: 'And for how many days will the tractor lane be blocked while the posts go in?',
        status: 'answered',
      },
    ],
  ),
  makeCase('e026', 'no-question', 'Drill team at the quarry', [
    {
      day: '2026-11-19',
      from: mia,
      to: [colin],
      body: `Dear Mr Frame,

our drill team starts at the quarry in December. On which days do you plan to blast? Could you also tell me whether our lorry may cross your weighbridge?

Kind regards
Mia Berg`,
    },
    {
      day: '2026-11-20',
      from: colin,
      to: [mia],
      body: `Dear Ms Berg,

we blast on 8 and 15 December, always at noon. Your lorry may cross the weighbridge at any time.

Colin Frame
Frame Quarry

Frame Quarry sells gravel and sand in all sizes. Ask us about our winter prices!

From: Mia Berg <mia@firm.example>
Sent: Thursday, 19 November 2026 10:00
To: Colin Frame <colin@frame-quarry.example>
Subject: Drill team at the quarry

Dear Mr Frame,

our drill team starts at the quarry in December. On which days do you plan to blast? Could you also tell me whether our lorry may cross your weighbridge?

Kind regards
Mia Berg`,
    },
    {
      day: '2026-11-23',
      from: mia,
      to: [colin],
      body: `Dear Mr Frame,

thank you, the team will stay away at noon on both days.

Kind regards
Mia Berg

From: Colin Frame <colin@frame-quarry.example>
Sent: Friday, 20 November 2026 10:00
To: Mia Berg <mia@firm.example>
Subject: RE: Drill team at the quarry

Dear Ms Berg,

we blast on 8 and 15 December, always at noon. Your lorry may cross the weighbridge at any time.

Colin Frame
Frame Quarry

Frame Quarry sells gravel and sand in all sizes. Ask us about our winter prices!

From: Mia Berg <mia@firm.example>
Sent: Thursday, 19 November 2026 10:00
To: Colin Frame <colin@frame-quarry.example>
Subject: Drill team at the quarry

Dear Mr Frame,

our drill team starts at the quarry in December. On which days do you plan to blast? Could you also tell me whether our lorry may cross your weighbridge?

Kind regards
Mia Berg`,
    },
  ]),
]

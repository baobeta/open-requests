import { inventedPeople, makeCase, type Case } from '@open-requests/core/case'
import type { Person } from '@open-requests/core/mail'

const { mia, tom, jana } = inventedPeople

const { hanne, oskar, yusuf, maeve, tobias, isabel, colin, ewa, marit, gerard, lotte, nadia, rolf } = {
  hanne: { name: 'Hanne Brix', address: 'hanne@brixgaard.example' },
  oskar: { name: 'Oskar Lundin', address: 'oskar@lundin-invest.example' },
  yusuf: { name: 'Yusuf Demir', address: 'yusuf@demir-solar.example' },
  maeve: { name: 'Maeve Quinn', address: 'maeve@quinn-estate.example' },
  tobias: { name: 'Tobias Rehm', address: 'tobias@stadtwerke-altfeld.example' },
  isabel: { name: 'Isabel Prado', address: 'isabel@prado-energia.example' },
  colin: { name: 'Colin Ashby', address: 'colin@ashby-parish.example' },
  ewa: { name: 'Ewa Lis', address: 'ewa@lis-logistics.example' },
  marit: { name: 'Marit Solberg', address: 'marit@solberg-kommune.example' },
  gerard: { name: 'Gérard Pons', address: 'gerard@mairie-saint-aubin.example' },
  lotte: { name: 'Lotte Krag', address: 'lotte@krag-architects.example' },
  nadia: { name: 'Nadia Haddad', address: 'nadia@haddad-leasing.example' },
  rolf: { name: 'Rolf Steiner', address: 'rolf@steiner-acoustics.example' },
} satisfies Record<string, Person>

export const repliesWithMarks: Case[] = [
  makeCase(
    'd001',
    'answered',
    'Panels on the south wall',
    [
      {
        day: '2026-11-24',
        from: lotte,
        to: [mia],
        body: `Hi Mia,

small question from the drawing table. Do the panels on the south wall need their own fuse box? And do they need a separate meter?

Lotte`,
      },
      {
        day: '2026-11-24',
        from: mia,
        to: [lotte],
        body: `Yes, both.

M.

On Tue, 24 Nov 2026 at 10:00, Lotte Krag <lotte@krag-architects.example>
wrote:

> Hi Mia,
>
> small question from the drawing table. Do the panels on the south wall
> need their own fuse box? And do they need a separate meter?
>
> Lotte`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Do the panels on the south wall need their own fuse box?', status: 'answered' },
      { emailNumber: 1, quote: 'And do they need a separate meter?', status: 'answered' },
    ],
  ),
  makeCase(
    'd002',
    'holding-reply',
    'Altfeld plant, control room plans',
    [
      {
        day: '2026-11-04',
        from: tobias,
        to: [mia],
        body: `Dear Ms Berg,

our control room is preparing its plans for next year. On which voltage level will the Altfeld plant be connected?

Kind regards
Tobias Rehm
Stadtwerke Altfeld`,
      },
      {
        day: '2026-11-05',
        from: mia,
        to: [tobias],
        body: `Dear Mr Rehm,

you would like to know on which voltage level the Altfeld plant will be connected. I will go through this with our grid engineer and write to you next week.

Best regards
Mia Berg

On 4 November 2026, Tobias Rehm wrote:
> Dear Ms Berg,
>
> our control room is preparing its plans for next year. On which
> voltage level will the Altfeld plant be connected?
>
> Kind regards
> Tobias Rehm
> Stadtwerke Altfeld`,
      },
    ],
    [
      { emailNumber: 1, quote: 'On which voltage level will the Altfeld plant be connected?' },
    ],
  ),
  makeCase(
    'd003',
    'no-question',
    'Walk through the quarry',
    [
      {
        day: '2026-11-05',
        from: mia,
        to: [gerard],
        body: `Dear Mr Pons,

Which day suits you better for the walk through the quarry, Tuesday or Wednesday?

Do you need a helmet and boots from us?

Kind regards
Mia Berg`,
      },
      {
        day: '2026-11-06',
        from: gerard,
        to: [mia],
        body: `Mia Berg wrote on 5 November 2026:

> Which day suits you better for the walk through the quarry, Tuesday or
> Wednesday?

Wednesday.

> Do you need a helmet and boots from us?

No, I will bring my own.

With kind regards
Gérard Pons`,
      },
      {
        day: '2026-11-06',
        from: mia,
        to: [gerard],
        body: `Then I will see you on Wednesday at ten at the lower entrance.

Mia Berg

On 6 November 2026, Gérard Pons wrote:
> Mia Berg wrote on 5 November 2026:
>
> > Which day suits you better for the walk through the quarry, Tuesday
> > or
> > Wednesday?
>
> Wednesday.
>
> > Do you need a helmet and boots from us?
>
> No, I will bring my own.
>
> With kind regards
> Gérard Pons`,
      },
    ],
  ),
  makeCase(
    'd004',
    'partly-answered',
    'Trees below the line',
    [
      {
        day: '2026-11-10',
        from: hanne,
        to: [mia],
        body: `Hello Mia,

I walked the line with my forester yesterday and we have two points.

How wide is the strip that has to stay free of trees below the overhead line?

Will I get extra rent for that strip, or is it already covered by the lease?

Best,
Hanne`,
      },
      {
        day: '2026-11-12',
        from: mia,
        to: [hanne],
        body: `Hello Hanne, see my notes below.

On 10 November 2026, Hanne Brix wrote:

> How wide is the strip that has to stay free of trees below the
> overhead line?

Fourteen metres on each side, measured from the middle of the line.

> Will I get extra rent for that strip, or is it already covered by the
> lease?

I need our lawyer for this one. She is back on Monday.

Mia`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'How wide is the strip that has to stay free of trees below the overhead line?',
        status: 'answered',
      },
      { emailNumber: 1, quote: 'Will I get extra rent for that strip, or is it already covered by the lease?' },
    ],
  ),
  makeCase(
    'd005',
    'direct',
    'Station behind the swimming pool',
    [
      {
        day: '2026-11-23',
        from: tobias,
        to: [mia],
        body: `Dear Ms Berg,

how many charging points can we run from the new station behind the swimming pool?

Tobias Rehm`,
      },
      {
        day: '2026-11-24',
        from: mia,
        to: [tobias],
        body: `Dear Mr Rehm,

twelve, with 22 kW each. If you want more, the station would need a bigger transformer.

Mia Berg

On 23 November 2026, Tobias Rehm wrote:
> Dear Ms Berg,
>
> how many charging points can we run from the new station behind the
> swimming pool?
>
> Tobias Rehm`,
      },
      {
        day: '2026-11-30',
        from: tobias,
        to: [mia],
        body: `Dear Ms Berg,

twelve is plenty, thank you. What would the bigger transformer cost us?

Tobias Rehm

On 24 November 2026, Mia Berg wrote:
> Dear Mr Rehm,
>
> twelve, with 22 kW each. If you want more, the station would need a
> bigger transformer.
>
> Mia Berg
>
> On 23 November 2026, Tobias Rehm wrote:
> > Dear Ms Berg,
> >
> > how many charging points can we run from the new station behind the
> > swimming pool?
> >
> > Tobias Rehm`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'how many charging points can we run from the new station behind the swimming pool?',
        status: 'answered',
      },
      { emailNumber: 3, quote: 'What would the bigger transformer cost us?' },
    ],
  ),
  makeCase(
    'd006',
    'answered',
    'Hedge along the access track',
    [
      {
        day: '2026-11-02',
        from: hanne,
        to: [mia],
        body: `Dear Mia,

my son wants to tidy up the hedge along the access track. From when to when is cutting forbidden under the permit?

Hanne Brix`,
      },
      {
        day: '2026-11-03',
        from: mia,
        to: [hanne],
        body: `Dear Hanne,

I have to ask our ecologist about that and will get back to you.

Mia

On 2 November 2026, Hanne Brix wrote:
> Dear Mia,
>
> my son wants to tidy up the hedge along the access track. From when to
> when is cutting forbidden under the permit?
>
> Hanne Brix`,
      },
      {
        day: '2026-11-09',
        from: mia,
        to: [hanne],
        body: `Dear Hanne,

the ecologist has called back: from 1 March to 30 September. Outside those months your son can cut as much as he likes.

Mia

On 3 November 2026, Mia Berg wrote:
> Dear Hanne,
>
> I have to ask our ecologist about that and will get back to you.
>
> Mia
>
> On 2 November 2026, Hanne Brix wrote:
>> Dear Mia,
>>
>> my son wants to tidy up the hedge along the access track. From when
>> to
>> when is cutting forbidden under the permit?
>>
>> Hanne Brix`,
      },
    ],
    [
      { emailNumber: 1, quote: 'From when to when is cutting forbidden under the permit?', status: 'answered' },
    ],
  ),
  makeCase(
    'd007',
    'buried',
    'Thank you for the village evening',
    [
      {
        day: '2026-11-09',
        from: colin,
        to: [mia],
        cc: [jana],
        body: `Dear Mia,

thank you for coming to our village evening. I have rarely seen the hall so full, and the model of the turbine is still standing next to the piano because the children will not let anybody take it away. Even Mr Tarrant, who has been against every new building since 1988, stayed until the end and ate two pieces of cake.

The mood was better than I had feared. People were surprised that the site will be busy for only seven months. What nobody could tell me is how often the road through the village will be cleaned during those months, and I need that answer for our parish letter, which closes on Friday week. Apart from that the letter is finished, and there will be a nice photo of you and the model on page one.

My wife sends her regards and the recipe for the plum cake, which you will find on the back of the programme.

Yours
Colin Ashby
Ashby Parish Council`,
      },
      {
        day: '2026-11-11',
        from: mia,
        to: [colin],
        cc: [jana],
        body: `Dear Colin,

it was a lovely evening for us too. Please keep the model, it has found the right home. And I will try the cake this weekend.

Mia

On Mon, 9 Nov 2026 at 10:00, Colin Ashby <colin@ashby-parish.example>
wrote:

> thank you for coming to our village evening. I have rarely seen the
> hall so full, and the model of the turbine is still standing next to
> the piano because the children will not let anybody take it away. Even
> Mr Tarrant, who has been against every new building since 1988, stayed
> until the end and ate two pieces of cake.
>
> [...]
>
> My wife sends her regards and the recipe for the plum cake, which you
> will find on the back of the programme.`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'What nobody could tell me is how often the road through the village will be cleaned during those months, and I need that answer for our parish letter, which closes on Friday week.',
      },
    ],
  ),
  makeCase(
    'd008',
    'partly-answered',
    'Two loan offers',
    [
      {
        day: '2026-11-17',
        from: oskar,
        to: [mia],
        body: `Mia,

both banks have replied. Option A is the shorter loan with 4.1 percent, option B runs three years longer with 3.8 percent. Which of the two would you take? Please also send me the repayment table for the one you choose, my partners want to see the yearly amounts.

Oskar`,
      },
      {
        day: '2026-11-17',
        from: mia,
        to: [oskar],
        body: `Option B.

Mia

On Tue, 17 Nov 2026 at 10:00, Oskar Lundin <oskar@lundin-invest.example>
wrote:

> Mia,
>
> both banks have replied. Option A is the shorter loan with 4.1
> percent, option B runs three years longer with 3.8 percent. Which of
> the two would you take? Please also send me the repayment table for
> the one you choose, my partners want to see the yearly amounts.
>
> Oskar`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Which of the two would you take?', status: 'answered' },
      {
        emailNumber: 1,
        quote: 'Please also send me the repayment table for the one you choose, my partners want to see the yearly amounts.',
      },
    ],
  ),
  makeCase(
    'd009',
    'answered',
    'Second crane',
    [
      {
        day: '2026-12-10',
        from: yusuf,
        to: [mia],
        body: `Hi Mia,

could you book a second crane for the week of 1 March?

Yusuf`,
      },
      {
        day: '2026-12-10',
        from: mia,
        to: [yusuf],
        body: `Hi Yusuf,

I will ask the crane company and let you know.

Mia

On 10 December 2026, Yusuf Demir wrote:
> Hi Mia,
>
> could you book a second crane for the week of 1 March?
>
> Yusuf`,
      },
      {
        day: '2026-12-14',
        from: yusuf,
        to: [mia],
        body: `Hi Mia,

no need for the second crane any more. The supplier has changed the lifting plan and we manage with one.

Yusuf

On Thu, 10 Dec 2026 at 10:00, Mia Berg <mia@firm.example>
wrote:

> Hi Yusuf,
>
> I will ask the crane company and let you know.
>
> Mia
>
> On 10 December 2026, Yusuf Demir wrote:
> > Hi Mia,
> >
> > could you book a second crane for the week of 1 March?
> >
> > Yusuf`,
      },
    ],
    [
      { emailNumber: 1, quote: 'could you book a second crane for the week of 1 March?', status: 'answered' },
    ],
  ),
  makeCase(
    'd010',
    'holding-reply',
    'Rent for the mast',
    [
      {
        day: '2026-10-19',
        from: maeve,
        to: [mia],
        body: `Hello,

when can I expect this year's rent for the measuring mast on my hill?

Maeve Quinn`,
      },
      {
        day: '2026-10-20',
        from: mia,
        to: [maeve],
        body: `Dear Ms Quinn,

thank you for your message. I have passed it on to our accounts team and will let you know what they say.

Mia Berg

On 19 October 2026, Maeve Quinn wrote:
> Hello,
>
> when can I expect this year's rent for the measuring mast on my hill?
>
> Maeve Quinn`,
      },
      {
        day: '2026-11-10',
        from: maeve,
        to: [mia],
        body: `Three weeks have gone by and I have heard nothing. So I ask again: when can I expect this year's rent for the measuring mast on my hill?

Maeve Quinn

On 20 October 2026, Mia Berg wrote:
> Dear Ms Quinn,
>
> thank you for your message. I have passed it on to our accounts team
> and will let you know what they say.
>
> Mia Berg
>
> On 19 October 2026, Maeve Quinn wrote:
> > Hello,
> >
> > when can I expect this year's rent for the measuring mast on my
> > hill?
> >
> > Maeve Quinn`,
      },
      {
        day: '2026-11-11',
        from: mia,
        to: [maeve],
        body: `Dear Ms Quinn, I am sorry about the silence. I am calling the accounts team again this morning.

Mia Berg

On 10 November 2026, Maeve Quinn wrote:
> Three weeks have gone by and I have heard nothing. So I ask again:
> when can I expect this year's rent for the measuring mast on my hill?
>
> Maeve Quinn
>
> On 20 October 2026, Mia Berg wrote:
> > Dear Ms Quinn,
> >
> > thank you for your message. I have passed it on to our accounts team
> > and will let you know what they say.
> >
> > Mia Berg
> >
> > On 19 October 2026, Maeve Quinn wrote:
> > > Hello,
> > >
> > > when can I expect this year's rent for the measuring mast on my
> > > hill?
> > >
> > > Maeve Quinn`,
      },
    ],
    [
      { emailNumber: 1, quote: "when can I expect this year's rent for the measuring mast on my hill?" },
    ],
  ),
  makeCase(
    'd011',
    'answered',
    'Before Thursday',
    [
      {
        day: '2026-12-08',
        from: oskar,
        to: [mia],
        body: `Mia, before I sit down with my partners on Thursday:

What share of our own money does the lender expect?

How many months can we wait before the first repayment?

Please also send me the fee schedule of the lender.

Oskar`,
      },
      {
        day: '2026-12-09',
        from: mia,
        to: [oskar],
        body: `Oskar Lundin wrote on 8 December 2026:

> What share of our own money does the lender expect?

25 percent.

> How many months can we wait before the first repayment?

Eighteen.

> Please also send me the fee schedule of the lender.

Attached. The second page is the one that matters.

Good luck on Thursday
Mia`,
      },
    ],
    [
      { emailNumber: 1, quote: 'What share of our own money does the lender expect?', status: 'answered' },
      { emailNumber: 1, quote: 'How many months can we wait before the first repayment?', status: 'answered' },
      { emailNumber: 1, quote: 'Please also send me the fee schedule of the lender.', status: 'answered' },
    ],
  ),
  makeCase(
    'd012',
    'german',
    'Tranchée près du cimetière',
    [
      {
        day: '2026-12-02',
        from: gerard,
        to: [mia],
        body: `Bonjour Madame Berg,

le conseil municipal se réunit le 15 décembre. Nous aurions besoin de savoir à quelle distance du cimetière passera la tranchée du câble.

Cordialement,
Gérard Pons`,
      },
      {
        day: '2026-12-04',
        from: mia,
        to: [gerard],
        body: `Bonjour Monsieur Pons,

j'ai bien reçu votre message. Je regarde les plans avec notre géomètre et je reviens vers vous lundi.

Cordialement,
Mia Berg

Le 2 décembre 2026 à 10:00, Gérard Pons a écrit :
> Bonjour Madame Berg,
>
> le conseil municipal se réunit le 15 décembre. Nous aurions besoin de
> savoir à quelle distance du cimetière passera la tranchée du câble.
>
> Cordialement,
> Gérard Pons`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'Nous aurions besoin de savoir à quelle distance du cimetière passera la tranchée du câble.',
      },
    ],
  ),
  makeCase(
    'd013',
    'no-question',
    'Barns in the noise model',
    [
      {
        day: '2026-11-19',
        from: rolf,
        to: [lotte],
        cc: [mia],
        body: `Hello Lotte,

I am building the noise model and I am missing two things from your office.

How high are the roofs of the two barns, measured at the ridge?

Please send me the drawing of the north side too.

Mia is copied so that she knows where we are.

Rolf`,
      },
      {
        day: '2026-11-20',
        from: lotte,
        to: [rolf],
        cc: [mia],
        body: `Hello Rolf,

On 19 November 2026, Rolf Steiner wrote:

> How high are the roofs of the two barns, measured at the ridge?

9.20 and 7.80 metres.

> Please send me the drawing of the north side too.

I will draw it on Monday, the old one is no longer right.

Lotte`,
      },
    ],
  ),
  makeCase(
    'd014',
    'holding-reply',
    'Two-sided modules',
    [
      {
        day: '2026-11-18',
        from: isabel,
        to: [mia],
        body: `Hello Mia,

the module supplier is offering us two-sided modules at almost the same price. How much more energy would the west field produce with them?

Isabel`,
      },
      {
        day: '2026-11-19',
        from: mia,
        to: [isabel],
        body: `Hello Isabel,

how much more energy the west field would produce with two-sided modules is worth a proper calculation, and I do not want to guess.

One detail I need from you first: are the tables tilted by 15 or by 25 degrees?

Mia

On 18 November 2026, Isabel Prado wrote:
> Hello Mia,
>
> the module supplier is offering us two-sided modules at almost the
> same price. How much more energy would the west field produce with
> them?
>
> Isabel`,
      },
      {
        day: '2026-11-20',
        from: isabel,
        to: [mia],
        body: `Hello Mia,

> One detail I need from you first: are the tables tilted by 15 or by 25
> degrees?

25 degrees.

Isabel`,
      },
      {
        day: '2026-11-20',
        from: mia,
        to: [isabel],
        body: `Thanks, now I can start. Give me until the end of next week.

Mia

Isabel Prado wrote on 20 November 2026:
> Hello Mia,
>
> > One detail I need from you first: are the tables tilted by 15 or by
> > 25
> > degrees?
>
> 25 degrees.
>
> Isabel`,
      },
    ],
    [
      { emailNumber: 1, quote: 'How much more energy would the west field produce with them?' },
    ],
  ),
  makeCase(
    'd015',
    'answered',
    'Rotor hub on the ferry',
    [
      {
        day: '2026-12-08',
        from: ewa,
        to: [tom],
        cc: [mia, jana],
        body: `Hello Tom,

the hub is on the ferry. Which order number belongs on the customs papers for the rotor hub? Is somebody there to unload it on Saturday 12 December?

Ewa Lis`,
      },
      {
        day: '2026-12-09',
        from: jana,
        to: [ewa],
        cc: [tom, mia],
        body: `Hello Ewa, Tom is on a turbine today, so I am answering for him.

* Ewa Lis [2026-12-08]:
> Which order number belongs on the customs papers for the rotor hub?

5520-17

> Is somebody there to unload it on Saturday 12 December?

Until one o'clock, yes.

Jana`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'Which order number belongs on the customs papers for the rotor hub?',
        status: 'answered',
      },
      { emailNumber: 1, quote: 'Is somebody there to unload it on Saturday 12 December?', status: 'answered' },
    ],
  ),
  makeCase(
    'd016',
    'copied',
    'Inverter pallets, 32 pieces',
    [
      {
        day: '2026-11-26',
        from: ewa,
        to: [tom],
        cc: [mia],
        body: `Hi Tom,

the inverter pallets leave our warehouse on Tuesday evening, 32 pieces on two trailers. Please tell me at which gate the drivers have to report.

Ewa`,
      },
      {
        day: '2026-11-27',
        from: tom,
        to: [ewa],
        cc: [mia],
        body: `Quoting Ewa Lis <ewa@lis-logistics.example>:

> Hi Tom,
>
> the inverter pallets leave our warehouse on Tuesday evening, 32 pieces
> on two trailers. Please tell me at which gate the drivers have to
> report.
>
> Ewa

Hi Ewa,

32 pieces is correct, that matches our order. The forklift on site can lift 2.5 tonnes, so the weight is no problem.

Tom`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Please tell me at which gate the drivers have to report.' },
    ],
  ),
  makeCase(
    'd017',
    'indirect',
    'Yield report for Peña Clara',
    [
      {
        day: '2026-12-03',
        from: isabel,
        to: [mia],
        body: `Hello Mia,

I am reading the yield report for Peña Clara on the train. What does P90 mean on page 4? And did you count the snow days in January?

Isabel Prado`,
      },
      {
        day: '2026-12-04',
        from: mia,
        to: [isabel],
        body: `Hello Isabel,

P90 is the yearly yield that the plant will reach or beat in nine out of ten years. Banks like it because it is careful.

The snow days are counted, eleven of them, all in January and February.

Mia

On Thu, 3 Dec 2026 at 10:00, Isabel Prado <isabel@prado-energia.example>
wrote:

> Hello Mia,
>
> I am reading the yield report for Peña Clara on the train. What does
> P90 mean on page 4? And did you count the snow days in January?
>
> Isabel Prado`,
      },
      {
        day: '2026-12-11',
        from: isabel,
        to: [mia],
        body: `Hello Mia,

now even I understand P90, and my father does too. He read the whole report over the weekend with a ruler and a pencil, and he found it very clear. He also walked up to the site, where the ground is nothing but rock on the upper side. We would sleep better if we knew how the posts will be fixed in that rock.

Best wishes from the mountains
Isabel Prado

On Fri, 4 Dec 2026 at 10:00, Mia Berg <mia@firm.example>
wrote:

> Hello Isabel,
>
> P90 is the yearly yield that the plant will reach or beat in nine out
> of ten years. Banks like it because it is careful.
>
> The snow days are counted, eleven of them, all in January and
> February.
>
> Mia
>
> On Thu, 3 Dec 2026 at 10:00, Isabel Prado
> <isabel@prado-energia.example>
> wrote:
>
> > Hello Mia,
> >
> > I am reading the yield report for Peña Clara on the train. What does
> > P90 mean on page 4? And did you count the snow days in January?
> >
> > Isabel Prado`,
      },
    ],
    [
      { emailNumber: 1, quote: 'What does P90 mean on page 4?', status: 'answered' },
      { emailNumber: 1, quote: 'And did you count the snow days in January?', status: 'answered' },
      { emailNumber: 3, quote: 'We would sleep better if we knew how the posts will be fixed in that rock.' },
    ],
  ),
  makeCase(
    'd018',
    'answered',
    'View from the church hill',
    [
      {
        day: '2026-11-16',
        from: colin,
        to: [jana],
        cc: [mia],
        body: `Dear Ms Weiss,

when will the parish receive the pictures that show the turbines from the church hill?

Colin Ashby`,
      },
      {
        day: '2026-11-17',
        from: jana,
        to: [colin],
        cc: [mia],
        body: `Dear Mr Ashby,

the photographer is waiting for a clear day. I will write as soon as I know more.

Jana Weiss

On 16 November 2026, Colin Ashby wrote:
> Dear Ms Weiss,
>
> when will the parish receive the pictures that show the turbines from
> the church hill?
>
> Colin Ashby`,
      },
      {
        day: '2026-12-01',
        from: colin,
        to: [jana],
        cc: [mia],
        body: `Dear Ms Weiss,

we have had three clear days in a row now, so I am trying again. When will the parish receive the pictures?

Colin Ashby

On 17 November 2026, Jana Weiss wrote:
> Dear Mr Ashby,
>
> the photographer is waiting for a clear day. I will write as soon as I
> know more.
>
> Jana Weiss
>
> On 16 November 2026, Colin Ashby wrote:
> > Dear Ms Weiss,
> >
> > when will the parish receive the pictures that show the turbines
> > from
> > the church hill?
> >
> > Colin Ashby`,
      },
      {
        day: '2026-12-02',
        from: jana,
        to: [colin],
        cc: [mia],
        body: `On 18 December, Mr Ashby. Ten prints and a file for your website.

Jana Weiss

On 1 December 2026, Colin Ashby wrote:
> Dear Ms Weiss,
>
> we have had three clear days in a row now, so I am trying again. When
> will the parish receive the pictures?
>
> Colin Ashby
>
> On 17 November 2026, Jana Weiss wrote:
> > Dear Mr Ashby,
> >
> > the photographer is waiting for a clear day. I will write as soon as
> > I
> > know more.
> >
> > Jana Weiss
> >
> > On 16 November 2026, Colin Ashby wrote:
> > > Dear Ms Weiss,
> > >
> > > when will the parish receive the pictures that show the turbines
> > > from
> > > the church hill?
> > >
> > > Colin Ashby`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'when will the parish receive the pictures that show the turbines from the church hill?',
        status: 'answered',
      },
    ],
  ),
  makeCase(
    'd019',
    'two-questions',
    'Risk sheet for the board',
    [
      {
        day: '2026-12-01',
        from: yusuf,
        to: [mia],
        body: `Hi Mia,

I am filling in the risk sheet for our board. For how many hours a year do you expect the grid operator to switch our park off? What are we paid for those hours?

Thanks
Yusuf`,
      },
      {
        day: '2026-12-03',
        from: mia,
        to: [yusuf],
        body: `Hi Yusuf,

good news from the site: the trench is closed, the cable has passed its test, and the switch-on in June stands. I thought your board would like to hear that.

Mia

Yusuf Demir wrote on 1 December 2026:
> Hi Mia,
>
> I am filling in the risk sheet for our board. For how many hours a
> year do you expect the grid operator to switch our park off? What are
> we paid for those hours?
>
> Thanks
> Yusuf`,
      },
    ],
    [
      { emailNumber: 1, quote: 'For how many hours a year do you expect the grid operator to switch our park off?' },
      { emailNumber: 1, quote: 'What are we paid for those hours?' },
    ],
  ),
  makeCase(
    'd020',
    'partly-answered',
    'Inspections during construction',
    [
      {
        day: '2026-12-07',
        from: marit,
        to: [mia],
        body: `Hello Mia,

two questions from our building department, which is new to wind farms. May our inspector enter the site without an appointment? And which papers must be kept in the site office for her?

Best regards
Marit Solberg`,
      },
      {
        day: '2026-12-08',
        from: mia,
        to: [marit],
        body: `On 7 December 2026, Marit Solberg wrote:
> Hello Mia,
>
> two questions from our building department, which is new to wind
> farms. May our inspector enter the site without an appointment? And
> which papers must be kept in the site office for her?
>
> Best regards
> Marit Solberg

Hello Marit,

yes, at any time during working hours. She only has to sign in at the entrance and wear a helmet.

As for the papers, I would rather look that up in the permit than tell you something wrong. You will hear from me.

Best regards
Mia`,
      },
    ],
    [
      { emailNumber: 1, quote: 'May our inspector enter the site without an appointment?', status: 'answered' },
      { emailNumber: 1, quote: 'And which papers must be kept in the site office for her?' },
    ],
  ),
  makeCase(
    'd021',
    'answered',
    'Noise report, page 9',
    [
      {
        day: '2026-11-25',
        from: marit,
        to: [mia],
        body: `Hello Mia,

a neighbour of the substation came to our office hour yesterday. He has read the noise report twice and he is still not sure what the number on page 9 stands for. Does the night value of 41 decibels include the hum of the transformer? He is a calm man, but he sleeps with the window open.

Best regards
Marit Solberg`,
      },
      {
        day: '2026-11-26',
        from: mia,
        to: [marit],
        body: `On 25 November 2026, Marit Solberg wrote:
> Hello Mia,
>
> a neighbour of the substation came to our office hour yesterday. He
has read
> the noise report twice and he is still not sure what the number on
page 9
> stands for. Does the night value of 41 decibels include the hum of the
> transformer? He is a calm man, but he sleeps with the window open.
>
> Best regards
> Marit Solberg

Hello Marit,

it does. The night value of 41 decibels is the sum of the turbines and the transformer. I will ask the authors to say so more clearly in the next edition.

Best regards
Mia`,
      },
    ],
    [
      {
        emailNumber: 1,
        quote: 'Does the night value of 41 decibels include the hum of the transformer?',
        status: 'answered',
      },
    ],
  ),
  makeCase(
    'd022',
    'german',
    'Schallprognose Brachfeld',
    [
      {
        day: '2026-11-12',
        from: rolf,
        to: [jana],
        cc: [mia],
        body: `Guten Tag Frau Weiss,

wir beginnen am Montag mit der Schallprognose für Brachfeld. Mit wie vielen Betriebsstunden pro Nacht sollen wir rechnen?

Mit freundlichen Grüßen
Rolf Steiner`,
      },
      {
        day: '2026-11-13',
        from: jana,
        to: [rolf],
        cc: [mia],
        body: `Guten Tag Herr Steiner,

die Betriebsstunden pro Nacht kläre ich mit dem Hersteller. Ich melde mich, sobald ich etwas höre.

Viele Grüße
Jana Weiss

Am 12.11.2026 schrieb Rolf Steiner:
> Guten Tag Frau Weiss,
>
> wir beginnen am Montag mit der Schallprognose für Brachfeld. Mit wie
> vielen Betriebsstunden pro Nacht sollen wir rechnen?
>
> Mit freundlichen Grüßen
> Rolf Steiner`,
      },
      {
        day: '2026-11-13',
        from: rolf,
        to: [jana],
        cc: [mia],
        body: `Vielen Dank für die schnelle Rückmeldung und ein schönes Wochenende!

Rolf Steiner

Am 13.11.2026 schrieb Jana Weiss:
> Guten Tag Herr Steiner,
>
> die Betriebsstunden pro Nacht kläre ich mit dem Hersteller. Ich melde
> mich, sobald ich etwas höre.
>
> Viele Grüße
> Jana Weiss
>
> Am 12.11.2026 schrieb Rolf Steiner:
>> Guten Tag Frau Weiss,
>>
>> wir beginnen am Montag mit der Schallprognose für Brachfeld. Mit wie
>> vielen Betriebsstunden pro Nacht sollen wir rechnen?
>>
>> Mit freundlichen Grüßen
>> Rolf Steiner`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Mit wie vielen Betriebsstunden pro Nacht sollen wir rechnen?' },
    ],
  ),
  makeCase(
    'd023',
    'no-question',
    'Signed loan papers',
    [
      {
        day: '2026-12-17',
        from: mia,
        to: [oskar],
        body: `Dear Oskar,

I posted the signed loan papers to you on Monday. Could you confirm that all four copies have arrived? And would you return one of them to us?

Kind regards
Mia`,
      },
      {
        day: '2026-12-17',
        from: oskar,
        to: [mia],
        body: `This is an automatic reply. I am travelling until 21 December and read my mail in the evening.

Oskar Lundin

On Thu, 17 Dec 2026 at 10:00, Mia Berg <mia@firm.example>
wrote:

> Dear Oskar,
>
> I posted the signed loan papers to you on Monday. Could you confirm
> that all four copies have arrived? And would you return one of them to
> us?
>
> Kind regards
> Mia`,
      },
      {
        day: '2026-12-22',
        from: oskar,
        to: [mia],
        body: `Dear Mia,

all four are here, and one is already on its way back to you. Merry Christmas to the whole team!

Oskar

On 17 December 2026, Mia Berg wrote:
> Dear Oskar,
>
> I posted the signed loan papers to you on Monday. Could you confirm that all four copies have arrived? And would you return one of them to us?
>
> Kind regards
> Mia`,
      },
    ],
  ),
  makeCase(
    'd024',
    'no-question-mark',
    'Soil people next week',
    [
      {
        day: '2026-11-26',
        from: maeve,
        to: [mia],
        body: `Mia,

which of my fields will your soil people walk across next week?

Maeve Quinn`,
      },
      {
        day: '2026-11-27',
        from: mia,
        to: [maeve],
        body: `Dear Ms Quinn,

The upper meadow and the orchard.

They come on Tuesday at eight and will be gone by noon.

Mia Berg

On 26 November 2026, Maeve Quinn wrote:
> Mia,
>
> which of my fields will your soil people walk across next week?
>
> Maeve Quinn`,
      },
      {
        day: '2026-11-28',
        from: maeve,
        to: [mia],
        body: `On 27 November 2026, Mia Berg wrote:

> The upper meadow and the orchard.

My bull is in the orchard, so please have them ring me before they open that gate.

> They come on Tuesday at eight and will be gone by noon.

That suits me.

Maeve Quinn`,
      },
    ],
    [
      { emailNumber: 1, quote: 'which of my fields will your soil people walk across next week?', status: 'answered' },
      { emailNumber: 3, quote: 'My bull is in the orchard, so please have them ring me before they open that gate.' },
    ],
  ),
  makeCase(
    'd025',
    'answered',
    'Switchgear at the end of the lease',
    [
      {
        day: '2026-10-26',
        from: nadia,
        to: [mia],
        body: `Dear Mia,

our lawyers have one gap left in the contract. Who will own the switchgear once the lease has ended?

Nadia Haddad`,
      },
      {
        day: '2026-10-27',
        from: mia,
        to: [nadia],
        body: `Dear Nadia,

do you mean the switchgear in the station or the small cabinet next to the barn?

Mia

On 26 October 2026, Nadia Haddad wrote:
> Dear Mia,
>
> our lawyers have one gap left in the contract. Who will own the
> switchgear once the lease has ended?
>
> Nadia Haddad`,
      },
      {
        day: '2026-10-28',
        from: nadia,
        to: [mia],
        body: `The one in the station.

Nadia

On 27 October 2026, Mia Berg wrote:
> Dear Nadia,
>
> do you mean the switchgear in the station or the small cabinet next to
> the barn?
>
> Mia
>
> On 26 October 2026, Nadia Haddad wrote:
> > Dear Mia,
> >
> > our lawyers have one gap left in the contract. Who will own the
> > switchgear once the lease has ended?
> >
> > Nadia Haddad`,
      },
      {
        day: '2026-10-29',
        from: mia,
        to: [nadia],
        body: `The landowner. She takes it over for one euro, see clause 14.

Mia

On 28 October 2026, Nadia Haddad wrote:
> The one in the station.
>
> Nadia
>
> On 27 October 2026, Mia Berg wrote:
> > Dear Nadia,
> >
> > do you mean the switchgear in the station or the small cabinet next
> > to
> > the barn?
> >
> > Mia
> >
> > On 26 October 2026, Nadia Haddad wrote:
> > > Dear Mia,
> > >
> > > our lawyers have one gap left in the contract. Who will own the
> > > switchgear once the lease has ended?
> > >
> > > Nadia Haddad`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Who will own the switchgear once the lease has ended?', status: 'answered' },
    ],
  ),
  makeCase(
    'd026',
    'partly-answered',
    'Leasing contract for the battery',
    [
      {
        day: '2026-12-02',
        from: nadia,
        to: [mia],
        body: `Dear Mia,

we are drawing up the leasing contract for the battery. Which date should we enter for the first payment?

Kind regards
Nadia Haddad`,
      },
      {
        day: '2026-12-03',
        from: mia,
        to: [nadia],
        body: `Dear Nadia,

1 March 2027, please.

Kind regards
Mia

On 2 December 2026, Nadia Haddad wrote:
> Dear Mia,
>
> we are drawing up the leasing contract for the battery. Which date
> should we enter for the first payment?
>
> Kind regards
> Nadia Haddad`,
      },
      {
        day: '2026-12-08',
        from: nadia,
        to: [mia],
        body: `Dear Mia,

thank you, the date is in the contract now. Our insurance team has just come back to me as well. They need a list of all equipment on the site with its purchase price, so please send me one.

Kind regards
Nadia Haddad

On 3 December 2026, Mia Berg wrote:
> Dear Nadia,
>
> 1 March 2027, please.
>
> Kind regards
> Mia
>
> On 2 December 2026, Nadia Haddad wrote:
> > Dear Mia,
> >
> > we are drawing up the leasing contract for the battery. Which date
> > should we enter for the first payment?
> >
> > Kind regards
> > Nadia Haddad`,
      },
      {
        day: '2026-12-09',
        from: mia,
        to: [nadia],
        body: `Dear Nadia,

understood, a list of all equipment on the site with its purchase price. Our buyer is on holiday until Monday, I will ask him then.

Kind regards
Mia

On 8 December 2026, Nadia Haddad wrote:
> Dear Mia,
>
> thank you, the date is in the contract now. Our insurance team has just come
> back to me as well. They need a list of all equipment on the site with its
> purchase price, so please send me one.
>
> Kind regards
> Nadia Haddad
>
> On 3 December 2026, Mia Berg wrote:
> > Dear Nadia,
> >
> > 1 March 2027, please.
> >
> > Kind regards
> > Mia
> >
> > On 2 December 2026, Nadia Haddad wrote:
> > > Dear Mia,
> > >
> > > we are drawing up the leasing contract for the battery. Which date
> > > should we enter for the first payment?
> > >
> > > Kind regards
> > > Nadia Haddad`,
      },
    ],
    [
      { emailNumber: 1, quote: 'Which date should we enter for the first payment?', status: 'answered' },
      {
        emailNumber: 3,
        quote: 'They need a list of all equipment on the site with its purchase price, so please send me one.',
      },
    ],
  ),
]

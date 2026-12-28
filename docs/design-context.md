# Design context: Open requests

This describes what the app must do and how it looks today. Use it to change the design or to start a new one. All people, projects and emails are invented.

## The app in one sentence

Open requests shows a project manager which client questions nobody has answered yet, and prepares the next step for some of them.

## Who uses it

Mia Berg is a project manager at a renewable energy consulting firm. She has several projects (solar, wind, storage) and a full mailbox. She opens the app between meetings, for a few minutes, mostly on a laptop and sometimes on a phone. She is not technical.

**Her problem:** a client asks something by email. The answer needs somebody else, new emails arrive on top, and the question is forgotten. The client has to ask again.

**What she must know within five seconds:**

1. Who has waited longest?
2. What do I do now?

## What she does

1. Opens the app and sees the open questions, longest wait first.
2. Opens one question.
3. Reads the prepared next step and checks it against the email and the sources.
4. Copies the message and sends it from her own mailbox. The app cannot send.
5. Marks the question. It leaves the list, the next one opens, and she can undo.

She repeats steps 2 to 5 until the list is empty. **This loop is the heart of the design.**

## The three next steps

| Next step | Meaning | What the app shows | Main button |
| --- | --- | --- | --- |
| Reply ready | The answer is in a project file or email | One message with its sources | Mark as answered |
| Ask first | Somebody else has the missing information | Message 1 to that person, message 2 to the person who asked | Mark as waiting on Eva Keller |
| You decide | The firm must decide something | No message, only the reason | Mark as answered |

More than half of the questions have **no prepared next step**. Then she reads the email and answers it herself. The design must look finished in this case too.

## What is on the screen

**Every question in the list**

- the person who asked, and the project
- the question (up to about 90 characters, sometimes in another language)
- how long it has waited, from 1 to 39 days
- the next step, if there is one

**An open question**

- the question, the person, their role (client, bank, authority), the project and the wait
- the next step and a short reason (one to three sentences)
- one or two messages, each with the receiver, the address, the text and a Copy button
- the sources: name of the file, date and the exact sentence
- the email conversation (one to five emails) with the question highlighted
- the actions: Mark as answered, Waiting on someone, Not a question

**Around it**

- four lists: Open (54), Waiting on someone (0), Cleared (0), Could not be checked (1). The last one appears only when there are such threads
- nine projects and "Unsorted", with 4 to 11 questions each, to filter by
- a filter for the next step: All 54, Reply ready 11, Ask first 8, You decide 6
- a small note: the emails are invented, and AI can miss a question

## How it looks today

![The layout](plans/2026-12-28-vue-page.png)

The picture is the aim. The page differs from it in small things: the lists on the left have icons, and only one button is green at a time.

**Three parts on a laptop**

| Part | What it shows |
| --- | --- |
| Rail on the left, dark green | The four lists and the projects, each with its count. The chosen one has a filled row. At the bottom, always in sight: where the emails come from and who found the questions |
| List in the middle, light grey | "12 people are waiting", the number of questions, the longest wait, and the filter for the next step. Then one row for each question |
| Open question on the right, white | Who asked, the question as the heading, the next step, the emails, and a bar with the buttons |

**Colours have one meaning each, and a word always says the same**

| Colour | Meaning |
| --- | --- |
| Green sign or card | Reply is ready |
| Blue sign or card | Ask somebody first |
| Amber sign, card or box | You decide, or check this |
| Red number of days | Waiting for 14 days or longer |
| Yellow behind words | The question in the email, or the quoted words in a source |
| Filled green button | The one main button |

**How it behaves**

- The first question is open from the start. After a change, the next one opens.
- A dark box at the bottom of the list says what was changed and offers Undo. It has no time limit.
- "Waiting on someone" opens a small form for the name.
- A question that waits or is cleared still shows its draft, now called "Prepared earlier".
- When a message has somebody in copy, a line above the text says who and quotes the words that asked for it.
- An empty list says what it means and offers one button for the next step.

**Smaller screens**

- From 768 to 1179 px the rail becomes a bar at the top. The list and the question stay side by side.
- Below 768 px the question covers the list and has "Back to the list". No question opens by itself.

The colours, sizes and font (Schibsted Grotesk) are in `apps/web/src/theme.css`. The reasons are in [the plan of the page](plans/2026-12-28-vue-page.md).

## Real text for your design

**List**

| Person | Project | Question | Wait | Next step |
| --- | --- | --- | --- | --- |
| Luc Moreau | Wind E | When will we receive the foundation drawings for Wind E? | 39 days | Ask Eva Keller first |
| Sanne de Wit | Heat Pump H | Ik hoor graag of de vergunning voor Warmtepomp H al binnen is. | 29 days | none |
| Paul Lind | Unsorted | Please send us a corrected invoice. | 23 days | none |
| Anna Roth | Solar A | What is the grid connection cost for Solar A? | 18 days | Reply is ready |
| Anna Roth | Solar A | Please also tell me who signs the land lease. | 18 days | You decide |

**An open question with a ready reply**

> **What is the grid connection cost for Solar A?**
> Anna Roth, client, asked 18 days ago in Solar A
>
> **The reply to Anna Roth is ready**
> The newest confirmed figure is in the Grid Desk letter of 30 October: 163,000 euros, binding. The 118,000 in the spring cost sheet is an old estimate.
>
> **To Anna Roth**, anna@client-a.example
> Hello Anna,
> the grid connection cost for Solar A is 163,000 euros. Grid Desk confirmed this price in writing, and it is binding.
> Best regards
>
> **Source:** Letter from Grid Desk about the grid connection, 30 October 2026
> "Cost of the grid connection: 163,000 euros. This price is binding and replaces the first estimate of April."

**An open question where she must ask first**

> **When will we receive the foundation drawings for Wind E?**
> Luc Moreau, client, asked 39 days ago in Wind E
>
> **Ask Eva Keller first, then tell Luc Moreau**
> No delivery date is in the files, and Eva Keller has not named one.
>
> **1. To Eva Keller**, outside partner, eva@structure.example
> Hello Eva,
> Could you please send us the foundation drawings for Wind E, and let us know when you expect to deliver them?
> Thank you and best regards
>
> **2. To Luc Moreau**, client, luc@client-e.example
> Hello Luc,
> Thank you for your patience. We are still waiting for the foundation drawings for Wind E. We do not have a confirmed date yet. As soon as we have it, we will write to you.
> Best regards

## Screens to design

For a new design, start with these, for a laptop (1440 × 900) and a phone (390 × 844):

1. The list, with a "Reply ready" question open
2. An "Ask first" question with two messages
3. A question with no prepared next step
4. Just after marking a question: the next one is open and Undo is visible

Then these, if you have time:

5. A "You decide" question
6. Waiting on someone: who we wait for, and Put back
7. Entering a name for "Waiting on someone"
8. Nothing left to answer
9. Loading ("Checking the emails", can take a minute) and "The list did not load" with Try again

## What must stay

- **Nothing is sent by the app.** It must be clear that a message is only prepared.
- **AI text is marked as AI text**, with the hint to check it before sending.
- **The receiver is always easy to see**, because a message to the wrong person does harm. A message can also go to somebody else, with the person who asked in copy.
- **Undo** stays until she uses it or closes it.
- **One main button** at a time.
- Readable for everybody: text contrast of at least 4.5 to 1, buttons at least 44 px high on a phone, and never colour alone to show a meaning.

## What you can change freely

Everything else: the layout, colours, font, spacing, icons, the order on the page and the words on the buttons. For example, there does not have to be a dark side bar, three columns, or an open question next to the list. It could also show one question at a time.

## How it is built

Vue, Tailwind CSS and Reka UI. Reka UI has no look of its own, so your design decides the look. Lists, filters, pop-ups, menus and tabs already work with the keyboard.

## What helps to build your design

A Figma link, pictures or even a photo of a sketch is enough. Best are screens 1 to 4, plus the colours and the font. Notes such as "this stays in place when I scroll" help too.

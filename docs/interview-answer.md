# Which problem to solve first for a renewable energy project manager

27 December 2026

## Answer

**Work first on client requests that are answered late or never, including the ones waiting on someone else's input.** If we build our own tool, this problem needs the fewest users to pay back: about 35 project managers, against about 90 for finding information and writing. If the firm only buys a tool, the two are almost equal (59% against 63%).

- **Finding information and writing: buy, don't build.** Microsoft 365 Copilot already covers both, with an estimated first-year ROI of 63% for a firm of 10 project managers. If the firm only wants something to buy, this is the safer choice.
- **Late requests: test a ready-made tool before building.** One example is Pidgy, an email assistant that lists who is waiting for an answer. Its estimated ROI is about 59% on the €19 a month plan for one person, but -3% on the €39 team plan for people who share clients.
- **Do not build for one small firm.** With 10 project managers, building returns -68%. Even above 35, buying at €19 stays better until about 70, if the bought tool works well enough.

These are estimates to show which assumptions matter, not forecasts. I interviewed nobody for this exercise.

## The situation I assume

A project manager at an EU consulting firm runs about 20 renewable energy projects and prepares investment packages, including grid connection cost and planning checks. Information sits in email, SharePoint and meeting notes. The project manager says that some client emails never get a reply.

## Five possible problems

| Problem | What I assume happens | Possible approaches | Approach I would pick |
| --- | --- | --- | --- |
| **1. Late requests** | A client's question is missed, forgotten or half answered | Outlook reminders; ready-made inbox tool; our own list of open requests | Test a ready-made tool, build only if it falls short |
| **2. Waiting on input** | The answer needs data from a grid company or colleague, and nobody chases it | Shared list; reminder tool; add "waiting on" to the list from problem 1 | Solve it together with problem 1 |
| **3. Finding information** | Time is lost searching email, SharePoint and notes | Better folders; Copilot; our own search | Copilot |
| **4. Writing** | Replies and status reports take too long | Templates; Copilot; our own drafting tool | Templates and Copilot |
| **5. Returned files** | Permit or grid files come back because something is missing | Checklist; second reader; automatic check | Checklist and second reader |

## ROI in the first year

For one firm with 10 project managers. Hours are per person who really uses the tool.

| Problem | Hours saved a year | Buy: ROI | Build: ROI |
| --- | --- | --- | --- |
| 1. Late requests | 31 | 14% | -72% |
| 2. Waiting on input | 17 | -55% | -80% |
| 3. Finding information | 22 | -16% | -89% |
| 4. Writing | 18 | -20% | -86% |
| 5. Returned files | 8 | No tool priced | -97% |

One tool can cover two problems for one price, so pairs are the fairer comparison:

| Pair | Buy: ROI, 10 project managers | Build: ROI, 10 | Build: ROI, 100 | Build pays back in one year at |
| --- | --- | --- | --- | --- |
| **1 + 2. Late requests and waiting on input** | 59% (-3% on the team plan) | -68% | **124%** | **About 35 project managers** |
| 3 + 4. Finding information and writing | 63% | -85% | 9% | About 90 project managers |

I also varied the assumptions at random, within the ranges in the appendix. Values close to the one I used were more likely than values at the ends:

- **To build,** 1 + 2 beat 3 + 4 in 80% to 86% of runs.
- **To buy,** 3 + 4 beat 1 + 2 in about 70% of runs.

That is why I would put our own work into 1 + 2, and buy a tool for 3 + 4.

**Building is not automatically better than buying.** At €19 a month, buying for 1 + 2 still gives more net value until about 70 project managers. At €39, until about 40.

**Selling the tool is a different calculation.** A seller earns the price, not the time saved. At €19 a month we would need about 225 paying users to pay back in one year, if the build succeeds and before sales costs. With the 15% chance of failure, it is about 330.

**Cheap options are not priced.** Reminders, templates and checklists need little money, but they take staff time that I could not estimate. The test below includes one.

## What the market shows

- **The problem is advertised, but I cannot show that people pay for it alone.** Superhuman's [product page](https://superhuman.com/products/mail) says "we often reply late". Its yearly recurring revenue was [estimated at $35 million](https://sacra.com/research/superhuman) in June 2025, for the whole email product.
- **Finding information has the strongest sign of demand in engineering.** MailManager files and searches project email. It was [built at Arup](https://mailmanager.com/about), an engineering firm, and [sold for £26.4 million](https://businesscloud.co.uk/news/ideagen-seals-26-4m-takeover-of-mailmanager) in 2022. This supports buying, because good products exist.
- **A general AI assistant did not speed up replies** in [one large trial](https://arxiv.org/pdf/2504.11436). Email time fell, but people did not answer more threads or answer faster. The trial did not measure requests that were never answered.
- **Saved time is not saved money.** In [Danish payroll data](https://bfi.uchicago.edu/wp-content/uploads/2025/04/BFI_WP_2025-56-3.pdf), AI chatbots had no clear effect on hours or pay. My ROI counts freed time, not cash.

## What would change my choice

| If this is true | Then |
| --- | --- |
| Late answers cause no extra work | Buying for 1 + 2 only breaks even (-1%). If missing input causes none either, it loses money (-17%). Start with 3 + 4 |
| The firm needs the €39 team plan | Buying for 1 + 2 does not pay back in the first year. Start with 3 + 4 |
| Only 20% of people use the tool | With 10 project managers, neither pair pays back in the first year |
| A returned file costs the firm about €12,000, not €400 | Building for problem 5 pays back in one year |

## First two weeks

**Before day 1:** get approval from the firm's IT and data protection contacts, because the tools read client email. If that takes longer, use past emails with names removed.

1. **Days 1–2: check the main assumption.** Ask five project managers for the late answers of the last 12 months that caused about a day of extra work, and confirm them in their mailboxes. I assume about 20. **Below 5, stop and start with 3 + 4**, because buying for 1 + 2 would then return only about 14%.
2. **Days 3–8: compare three options** on the same past requests:
   - Outlook reminders and a shared list
   - a ready-made tool
   - the prototype below, which lists each open question, its project, the days waiting and who owes the next step. It is built, but it cannot read the firm's past emails yet
3. **Days 9–10: decide.** Use the cheapest option that finds at least 95% of the open requests with under 20% false alarms. For a firm of 10, do not buy one that needs the €39 team plan, because it does not pay back in the first year. Build only if the first two fail, the prototype passes, and at least about 35 project managers would use it. If nothing fits, start with 3 + 4.

**The prototype** only reads email. AI lists each question with its exact words, fixed rules check the quote and count the days, and the project manager closes each item. It never sends anything.

**I have already built a first version and tested it on invented emails.** Two final tests used 160 email threads that played no part in building it, with 123 open questions:

| Method | Open questions found | False alarms |
| --- | --- | --- |
| Simple word rules | 26 of 123 (21%) | 37 of 63 listed |
| AI (Claude Haiku 5.5), three runs | 123 of 123 in every run | 1 or 2 of about 124 listed |

- **The first version failed an earlier test in two of three runs.** It found the questions but took a related reply for an answer. Now the AI must quote the words that answer a question, and fixed rules check that quote.
- **I made that check stricter once more after the final tests.** One more run on the same emails again found all 123, with 3 false alarms.
- **This does not show how it does on real email.** AI also wrote and labelled the test emails. That is why days 3–8 use the firm's own past requests.

**A second part prepares the next step for each open question.** An AI agent reads the thread and the project files, then proposes one of three steps: a reply, a question to the person who knows, or a decision for the project manager. Fixed rules check every draft: each fact needs a source, the receiver must fit, and no date may be promised. The same tools work in Claude Desktop through an MCP server. Nothing is sent, and a person reads every draft.

- **The next step is reliable on invented email.** In two tests with requests the agent had never seen, it chose the right step in all 144 cases.
- **The wording is not yet reliable.** In the first test, only 59 of 72 drafts could be sent as written, mostly because one rule was too strict. After a fix, 70 of 72 could, and none was harmful.
- **By its own pass mark, the second test still failed,** because of one number written in another spelling. I report it as not passed.
- **AI agents judged the drafts, not people.**

## What the prototype can do now

On 29 December 2026 it is a small application, still tested only on invented emails.

- **It has a database.** Emails, results and choices stay after a restart.
- **People sign in with Google,** and each sees only their own mailbox. The tool may only read, and reads only one Gmail label.
- **It checks for new email in the background.** A note on the page says when a new question has arrived.
- **Paid AI has a spending limit** a day, for each person and for everybody together.
- **Somebody else can run it.** It has containers, HTTPS, health routes, a backup with a restore check, and an operator's guide.

**How it was checked:** the last recorded run had 5,964 automatic tests, and all passed. The database, the sign-in and the background checks each had an independent code review and security review, by AI agents and not by people. The findings were fixed, or are written down as open. The review of the last phase, running it for a team, is not recorded yet. The trials used an invented Google.

**What was not done:**

- It never ran against real Google or real client emails, and its costs were never compared with a real Claude bill.
- It is not in a cloud and has no real domain. Google's verification for reading Gmail is still open.
- It cannot read Outlook. For real emails it has no projects and no prepared replies yet.
- A hosted app for a team is my assumption. I confirmed it with no user.

**Where to look:** the code is at https://github.com/baobeta/open-requests. With Node 24 and Vite+, run `vp install` once, then `vp run start`. This shows the invented emails without any account. A demo video of 1 min 45 s exists, but it is not in the repository.

## Limits

- No study I found measures how often energy consultants answer late, or what it costs them.
- Most evidence comes from large firms using general AI assistants, not small consultancies.
- Tool features and prices come from vendors' pages. I tested no tool.

## Appendix: assumptions and formula

Ranges are in brackets. Values for problems 1 to 5 are separated by slashes.

| Input | Value used (range) | Basis |
| --- | --- | --- |
| Labour cost | €50 an hour (25–65) | **Evidence.** Architecture and engineering firms in 2024: Germany €48.85, Netherlands €50.35, Spain €28.82, Poland €21.85 ([Eurostat, activity M71](https://ec.europa.eu/eurostat/databrowser/view/lc_ncostot_r2/default/table?lang=en)) |
| Share who really use the tool | 40% (20–65) | **Evidence from Copilot.** Just under 40% of workers given it used it in a typical week, in a [trial at 66 large firms](https://arxiv.org/pdf/2504.11436) with mostly Microsoft authors |
| Developer cost | €500 a day (250–720) | **Evidence.** Close to the average in German and Dutch IT firms, about €470 to €480 (same Eurostat table, activity J62) |
| Extra build effort | +20% (0–100%) | **Evidence.** The median overrun was [21% in 42 projects](https://web-backend.simula.no/sites/default/files/publications/SE.3.Moloekken-Oestvold.2004.pdf) and [zero in a much larger study](https://arxiv.org/pdf/2210.01573), where the average project still cost 1.8 times its estimate |
| Chance a build fails | 15% (10–20) | **Weak evidence.** [14% of very small outsourced projects](https://web-backend.simula.no/sites/default/files/publications/Simula.simula.1986.pdf) were cancelled or rated poor. Larger ones failed more often |
| Tool price per user a month | €19 for 1 + 2, €18.20 for 3 + 4 | **Evidence.** Yearly billing, without VAT. [Pidgy](https://www.pidgy-ai.com/pricing) Pro is for one person's own mailbox. If people share clients, the vendor recommends Team at €39. [Copilot](https://www.microsoft.com/en-ie/microsoft-365-copilot/pricing) needs an existing Microsoft 365 plan. €18.20 is its normal price. I did not use the first-year discount to €15.60, which ends on 31 December 2026 and would raise the ROI for 3 + 4 to about 78% |
| Minutes saved a day | 4 / 3 / 6 / 5 / 0 (0–10 / 0–7 / 2–18 / 0–15 / 0) | **My assumption.** The total of 18 is below the 24 minutes of email time a day that users saved in the [Copilot trial](https://arxiv.org/pdf/2504.11436) |
| Late answers with extra work | 4 a year (0–8), half avoided (20–70%), 8 hours each (2–16) | **My assumption.** I found no data |
| Answers held up by missing input | 3 a year (0–6), a quarter avoided (10–40%), 8 hours each (2–16) | **My assumption**, not overlapping with late answers. If they are the same cases, the 59% falls to about 43% |
| Returned files | 6 files a year, 35% returned, half avoided, 8 hours each | **Mostly my assumption.** The closest figures: [about 20%](https://www.footanstey.com/our-insights/articles-news/gate-2-has-closed-and-the-clock-is-ticking/) of files in a one-time British grid check had to be sent again, and [64%](https://www.dortmund.de/newsroom/nachrichten-dortmund.de/neue-konzepte-mehr-service-so-wird-bauen-in-dortmund-schneller.html) of building applications in Dortmund arrive incomplete |
| Build effort in days | 25 / 20 / 45 / 30 / 60 (15–45 / 12–35 / 25–80 / 15–50 / 35–120) | **My assumption.** Pairs share 10 days: 35 for 1 + 2, 65 for 3 + 4 |
| Share of the benefit a bought tool gives | 70 / 50 / 70 / 80% (40–90 / 30–80 / 40–90 / 50–100%) | **My assumption** |
| Setup of a bought tool | 3 days (2–6) | **My assumption** |
| Running cost of our own tool | €10 / 8 / 15 / 15 / 10 a month per user, plus 15% of the build cost a year | **My assumption.** €10 for 1 + 2 together, €15 for 3 + 4 |
| Working days a year | 220 | **My assumption** |

**ROI** = (value − cost) ÷ cost

- **Value** = hours saved × labour cost × share who use the tool × number of project managers. For buying, multiply by the share of the benefit the tool gives. For building, multiply by 85%, because 15% of builds fail.
- **Cost of buying** = licences + setup.
- **Cost of building** = days × €500 × 1.2, plus 15% of that for upkeep, plus running cost.

**Example, buying for problem 1:**

1. Hours: 4 minutes × 220 days = 15 hours, plus 4 late answers × half avoided × 8 hours = 16 hours. Together about 31 hours.
2. Value: 31 × €50 × 40% × 10 people × 70% = about €4,300.
3. Cost: €2,280 for licences + €1,500 for setup = €3,780.
4. ROI: about 14%.

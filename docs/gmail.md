# Your own Gmail

People can sign in with Google and see which questions in their own emails are still open. Read [Before real email is used](before-real-email.md) first, and ask your firm before you use work emails.

There are two ways to start the page:

| Command | Who sees what |
| --- | --- |
| `vp run start` | No sign-in. Everybody sees the invented emails |
| `vp run start --mailbox gmail` | Everybody signs in with Google and sees only their own emails, choices and results |

To look at the sign-in first without a Google account, run `vp run sign-in-trial`.

**Set up once.** You need a Google account and the [Google Cloud console](https://console.cloud.google.com/).

1. Create a project: open the menu, IAM & Admin, Create a Project.
2. Enable the Gmail API: open the menu, APIs & Services, Library, search for "Gmail API" and click Enable.
3. Set up the consent screen: open the menu, Google Auth platform, Branding, and click Get started. Enter a name and your email address. Under Audience, choose External. A firm with its own Google Workspace chooses Internal, and then skips step 5.
4. Name what the tool asks for: in Google Auth platform, open Data Access, click Add or remove scopes and add `openid`, `email` (shown as `.../auth/userinfo.email`) and `https://www.googleapis.com/auth/gmail.readonly`.
5. Add the people who may test: in Google Auth platform, open Audience. The publishing status must be Testing. Click Add users under Test users and enter the Gmail address of each person.
6. Create the client: in Google Auth platform, open Clients, click Create client and choose the application type **"Web application"**. Under Authorized redirect URIs, add `<PUBLIC_ADDRESS>/api/sign-in/answer`. Without the setting `PUBLIC_ADDRESS` this is `http://127.0.0.1:4310/api/sign-in/answer`. Click Create, and copy the client ID and the client secret now, because Google shows the whole secret only once.

   A "Desktop app" client of an earlier version does not work here. Create a new one.
7. Put the settings into the `.env` file in the root of the repository.

| Setting | What it is |
| --- | --- |
| `GOOGLE_CLIENT_ID` | The client ID of step 6 |
| `GOOGLE_CLIENT_SECRET` | The client secret of step 6 |
| `TOKEN_KEY` | The key that seals the Gmail permission of each person in the database. Make one with `openssl rand -base64 32` |
| `SIGN_IN_ADDRESSES` | The Google addresses of the people who may sign in, separated by commas. Nobody else can |
| `GMAIL_LABEL` | The name of the Gmail label. Only threads with this label are read, for everybody. After a change, the emails of the new label are fetched when a person opens the page |
| `FIRM_DOMAIN` | Can be left out. The email domain of the firm, for example `firm.example`. People with such an address count as colleagues. Without it, everybody except the owner of the mailbox counts as outside. Never use a public domain such as gmail.com |
| `PUBLIC_ADDRESS` | Can be left out. The address that people open, without a path, for example `http://localhost:4310`. Without it: `http://127.0.0.1` and the port. Only `localhost` and `127.0.0.1` can have `http` |
| `CHECK_EVERY_MINUTES` | Can be left out. How often the emails of each person are checked in the background, from 5 to 1440 minutes. Without it: 15 |
| `TRUSTED_PROXY` | Can be left out. Only when a proxy stands before the page: its address, for example `10.0.0.7` or the network `10.0.0.0/24`, or more of them separated by commas. A network can be /8 at most, and /32 with IPv6. The page then believes what the proxy writes about the address of the visitor in `X-Forwarded-For`. Without it, all visitors behind a proxy share one limit. Name only your own proxy: whoever is named here can pretend to be any address. The proxy must pass on the `Host` header as it came |
| `LISTEN_ADDRESS` | Can be left out. The IP address of this computer on which the page takes requests, or `0.0.0.0` for all of them. Without it: `127.0.0.1`, so only programs on this computer reach it. Only a container needs another one. The page with invented emails ignores it, because it has no sign-in |
| `KEEP_EMAILS_DAYS` | Can be left out. A conversation is deleted here this many days after its last email, from 31 to 3650. Without it: 90. See [Checking in the background](#checking-in-the-background) |
| `FINDER` | Leave it out for real emails until the list in [Before real email is used](before-real-email.md) is done. The name of a Claude model, for example `claude-haiku-5-5`. **It then sends the emails of everybody who signs in to Claude, and costs money.** It works only together with `ANTHROPIC_API_KEY` and the next two settings, and the program refuses to start without them, except with `--finder rules`, which never calls Claude. It also refuses `ANTHROPIC_LOG`, because the library of Claude would then print the emails |
| `AI_LIMIT_PER_PERSON_AND_DAY` | The most that Claude may cost for one person on one day, in whole US cents from 1 to 1000. A model in `FINDER` needs it. How much is sensible: see [Checking in the background](#checking-in-the-background) |
| `AI_LIMIT_PER_DAY` | The most that Claude may cost on one day for everybody together, in whole US cents from 1 to 10000. A model in `FINDER` needs it. This sum belongs to no person, so it stays when somebody deletes their emails here and signs in again |
| `TOKEN_KEY_BEFORE` | Only while you change the key: see below |

**Secrets can come from files,** for example from Docker secrets. Add `_FILE` to the name of the setting, and give the full path of a file that holds the secret and nothing else: `GOOGLE_CLIENT_SECRET_FILE`, `TOKEN_KEY_FILE`, `TOKEN_KEY_BEFORE_FILE`, `ANTHROPIC_API_KEY_FILE` and `DATABASE_URL_FILE`. Set the secret or its file, never both. `DATABASE_URL_FILE` works for every command, and `ANTHROPIC_API_KEY_FILE` only for `vp run start`.

**Then use it.**

1. In Gmail, each person makes the label and gives it to the emails that should be checked. Private emails and newsletters without the label stay in Gmail.
2. Run `vp run start --mailbox gmail` and open exactly the address that the terminal prints.
3. Click "Sign in with Google" and allow the access to Gmail. In Testing, Google warns that it has not verified the app.
4. The tool fetches the threads with the label that have an email in the last 30 days, at most 200. The list opens by itself. A thread that Google does not hand over, or that has an unknown form, is left out, and the page says how many are missing. Google allows about 50 threads per minute, so the first time can take a few minutes.

The menu with your address has three entries:

| Entry | What it does |
| --- | --- |
| Check for new email | Checks now instead of at the next planned time, at most every 5 minutes. After a check that failed, you can try again after one minute |
| Sign out | Ends the session in this browser. Your emails and the permission stay, so the next sign-in is quick. **Your emails are still checked in the background** |
| Delete my emails and sign out | Deletes your fetched emails, results, choices and the saved permission from the database, ends all your sessions, stops the checks in the background, and withdraws the permission at Google. Your emails in Gmail stay as they are. What can stay for some time is explained below |

A session ends after 60 minutes without use, and after 8 hours at the latest. An open page asks for news once a minute, which counts as use. It stops asking after 5 minutes without a movement of the mouse or a key, and while its window is hidden. Only while the first emails are fetched does it go on without a movement, because the list then opens by itself.

## Checking in the background

The emails of each person are checked every 15 minutes, or as often as `CHECK_EVERY_MINUTES` says. An open page shows new questions by itself. A note above the list says how many arrived, and its button "Show" opens them one by one.

| Where the data is kept | What checks the emails |
| --- | --- |
| In a folder, which is the normal case | `vp run start --mailbox gmail` does it itself. Nothing is checked while it is stopped |
| On a Postgres server | `vp run worker`, a second program that must run beside the page. It reads the same `.env` file. When it does not run, the page and its menu say after 5 minutes that the emails are not checked |

- **What is checked:** only threads with the label. The tool asks Google which threads have the label now, and reads only those that are new or changed. The first time, after a change of the label and every 7 days, it reads everything again. A thread that lost the label or was deleted in Gmail leaves the list and the database at the next check, while its last email is less than 29 days old. After that Gmail does not list it any more, so the tool cannot see such a change. The thread then stays with its results and choices, because a question that waits for long is the one that must not disappear. It leaves when its last email is older than `KEEP_EMAILS_DAYS`. After a change of the label only threads with the new label stay.
- **For whom:** for people who signed in within the last 14 days and are in `SIGN_IN_ADDRESSES`. Whoever comes back later signs in, and the checks go on.
- **How a person stops it:** with "Delete my emails and sign out". Signing out does not stop it. Without a new sign-in it ends after 14 days, and the emails that were fetched stay in the database until they are older than `KEEP_EMAILS_DAYS`. The sign-in screen and the menu say this too.
- **Old emails are deleted** by the same program that checks the emails, when it starts and once a day. A conversation goes with its results when its last email is older than `KEEP_EMAILS_DAYS`. This also happens for people who do not sign in any more, and nothing is deleted in Gmail. Your choices stay, with the text of the question. The page says for how many days emails are kept.
- **When a check fails,** the tool tries again after 1, 2, 4, 8 and 16 minutes, and then at the usual time. The page keeps the earlier list and shows a quiet note with "Try again". When only a person can solve the problem, for example because Google ended the permission, the checks stop until that person signs in again or a try with the button works. The menu then says so, with the reason and what to do.
- **After you change a setting or update this tool,** start the page and the worker again. After an update, run `vp install` between stopping and starting them, and with a Postgres server then also `vp run migrate`.
- **After a deletion** the next sign-in fetches everything again, so each "delete and sign in" costs a full fetch at Google.

**With Claude instead of the word rules,** each conversation is checked once, when a person opens the list, and again only after it changed. So the first list can take some minutes. One limit counts for each person and one for everybody together, on each day in UTC. When one of them is reached, the other conversations are listed as not checked until the next day.

- **The limits are the most that is spent,** calculated with the prices in `packages/core/src/aiSpending.ts`. Compare these with the current prices of Anthropic before you use this. Before each check the highest possible price is counted, and the check starts only when it still fits. After the check the real price replaces it. So a little of the limit can stay unused, and for a moment more is counted than was spent. When only the running checks of another person take the place in the limit, the page says that other conversations are being checked right now. Opening it again after a few minutes then helps. A real price above the counted one is written into the log.
- **The highest possible price of one conversation** is 0.9 to 1.7 cents with `claude-haiku-5-5`, 17 to 33 cents with `claude-sonnet-5-6` and 34 to 66 cents with `claude-opus-5-6`. A limit below it means that the conversation is never checked, and the page says so. The real price is normally much lower.
- **A conversation above 80,000 bytes,** which is about 80,000 letters in English, is not sent and costs nothing. The page says that it is too long.
- **When Claude cannot be reached or refuses the service,** for example because of a wrong key or too many requests, nothing is counted, the other conversations of this visit are not sent, and the page says so. The page also names the reason when the spending limit in your account at Anthropic is reached. Raise it there, and the next visit checks everything that is left.
- **When Claude refuses one conversation,** nothing is counted either. If Claude answered a later one of the same visit, the reason is this conversation, and it is not sent again on the same day. Otherwise it is sent again at the next visit.
- **When a request breaks off and nobody knows what Claude did,** the highest possible price stays counted, and this conversation is not sent again on the same day. The same price stays counted when the program is stopped during a check or when an answer comes without usable numbers of tokens. An answer that cannot be used costs its real price, and that conversation is not checked again on the same day.
- **A call of Claude ends after 60 seconds without any sign of life, and after 3 minutes in any case.** An answer has at most 16,000 tokens, so 3 minutes are enough at about 90 tokens per second. Most answers are much shorter. After such an end the rest of the visit is not sent, so nobody waits for one silent call after the other.

**What you should know**

- **It only reads.** The permission does not allow this tool to send, change or delete an email.
- **The Gmail permission is sealed with `TOKEN_KEY`, but the emails are not encrypted.** They are readable text in the database. Everybody who can open the database can read the emails of all people. Everybody who has the database and the key can also read their Gmail.
- **To change the key,** make a new one for `TOKEN_KEY`, put the old one into `TOKEN_KEY_BEFORE` and start the page again. The permission of a person is sealed with the new key when their emails are checked the next time. Remove `TOKEN_KEY_BEFORE` when that has happened for everybody. A person whose emails were not checked in the meantime must sign in again.
- **If somebody else may have seen the key,** a new key alone does not help: with a copy of the database, the old key still opens the old Gmail permissions, and Google still accepts them. Do this in this order, and change the key last:
  1. Everybody who signed in chooses "Delete my emails and sign out". Whoever cannot do that removes the app in [their Google Account](https://myaccount.google.com/linkedapps). Only this ends the permission at Google.
  2. In the Google Cloud console, open Clients in Google Auth platform, make a new client secret, put it into `GOOGLE_CLIENT_SECRET` and delete the old secret there. Without the old secret, a stolen permission cannot be used.
  3. Make a new `TOKEN_KEY`, leave out `TOKEN_KEY_BEFORE` and start the page again. Then everybody signs in again.
- **To stop somebody's access,** remove the address from `SIGN_IN_ADDRESSES` and start the page and the worker again. Then the emails of that person are not checked any more, but those that were fetched stay in the database until they are older than `KEEP_EMAILS_DAYS`. Ask the person to choose "Delete my emails and sign out" first.
- **Deleted text can stay in files for some time.** "Delete my emails and sign out" removes everything of you from the tables. Without a Postgres server, the tool also writes the table files again without your data, but the log of the database in `data/database/pg_wal` can keep parts of it until new data overwrites them. On a Postgres server, the server decides when it overwrites the files. Backups keep what they have. To remove everything at once, see [Delete everything](#delete-everything).
- **Old emails leave the database only while the program that checks them runs.** Each check removes the threads that were deleted or lost the label in Gmail while their last email was less than 29 days old. When the checks of a person have stopped, for example 14 days after the last sign-in, their last emails stay until they are older than `KEEP_EMAILS_DAYS`. Your choices stay longer, with the text of the question, until you delete your data.
- **While the Google project is in Testing, Google ends the permission after 7 days.** Then the page asks the person to sign in again. The earlier emails stay on the list.
- **The word rules are free and stay on this computer,** but they only notice question marks and count every later reply from inside as an answer. Claude can check real emails only when `FINDER`, `AI_LIMIT_PER_PERSON_AND_DAY` and `AI_LIMIT_PER_DAY` are all set. This was tested with an invented finder only, never with real emails or a paid run.
- **Earlier emails that are repeated in a reply are left out.** This works for English, German, Dutch, French and Spanish mail programs. Text that somebody writes below the start of such a repeated email is lost too.
- **Attachments are not read.** An email without readable text is left out, also when it is your answer. Its question then stays open.
- **There are no projects, project files or prepared replies for real emails yet.** `vp run list`, `vp run agent` and the MCP server read the invented emails only.
- **Without `LISTEN_ADDRESS` the page answers only on this computer,** so everybody must open it there. Use an address with `http` only on a computer that nobody else uses. A browser sends the cookie of your session to every program that answers at `http://127.0.0.1`, whatever its port is. Another program on this computer, or another user of it, can then use your session until it ends. While you are signed in, do not open a local page of a program that you do not trust in the same browser.
- **It was tried with Chrome only.** Safari may refuse the sign-in at an address with `http`, because the cookies are marked as secure.

**If you used the commands `gmail-connect` and `gmail-fetch` of an earlier version,** delete the folder `data/mail` by hand. It can hold a Gmail permission that is not encrypted, and emails. The tool does not read it any more. Also remove the old app in [your Google Account](https://myaccount.google.com/linkedapps). The emails that were fetched then stay in the database, and the page does not show them. To remove them too, see [Delete everything](#delete-everything).

## Delete everything

This deletes the data of all people, and all drafts and choices. To delete only your own data, use the menu in the page. Stop the page and all other commands first.

1. Delete the folders `data/database`, `data/mail` and `data/drafts`. If `DATABASE_URL` names another folder, delete that one too.
2. If you use a Postgres server, run this in its database. It empties the tables of this tool:

   ```sql
   truncate table thread, thread_check, draft, mark, person, gmail_connection, session, job, worker_sign, spending, spending_of_everybody;
   ```
3. Everybody who signed in removes the app in [their Google Account](https://myaccount.google.com/linkedapps), because this way does not withdraw the permission at Google.
4. Backups of `data/` or of the server, and the files in `BACKUP_FOLDER`, still have the emails. Delete them too.

If you [run it for a team](operations.md), the database, the certificates and the containers go with `docker compose --env-file ~/open-requests/settings.env --file deploy/compose.yaml down --volumes`. Do step 3 before, and delete the backups.

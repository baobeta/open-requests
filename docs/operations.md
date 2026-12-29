# When something goes wrong

This page is for the person who runs the tool for a team, set up as in [Run it for a team](../README.md#run-it-for-a-team). You do not need to know the code.

## Before you start

The commands here use two short forms. Set them once in each terminal, with your own paths:

```bash
cd /path/to/this/repository
export BACKUP_FOLDER=/var/backups/open-requests DATABASE_CONTAINER=open-requests-database-1
alias open-requests='docker compose --env-file ~/open-requests/settings.env --file deploy/compose.yaml'
```

**Never use `open-requests down --volumes`.** It deletes the database with everything in it. `open-requests stop` and `open-requests down` keep it.

**Look here first,** with your own address:

```bash
curl https://requests.firm.example/readyz
open-requests ps --all
open-requests logs --tail 20 server worker
```

| What `/readyz` says | What to do |
| --- | --- |
| `{"isReady":true,...}` | Everything runs |
| `"problem":"worker"` | [The worker stopped](#the-worker-stopped) |
| `"problem":"late-checks"` | [The checks are late](#the-checks-are-late) |
| `"problem":"database"` | Run `open-requests logs --tail 20 database`. "No space left on device" means that [the database is full](#the-database-is-full). When `ps` does not show the database as running, start it with `open-requests up --detach --wait` |
| `"problem":"migrations"` | The program and the tables are not of the same version. The log of the server says which one is older. See [A new version is installed](#a-new-version-is-installed) |
| No answer, or an answer with 502 | The page does not run. Run `open-requests up --detach --wait` |

In `open-requests ps --all`, `database`, `server`, `worker` and `proxy` must be "Up". `certificate`, `migrate` and `rights` must be "Exited (0)": they do their work once at each start. **"Restarting" means that a program ends again and again,** mostly because a setting is wrong. `up` does not tell you this. The log of that program names the setting.

The log never holds the text of an email, a name or an address. You can show it to somebody who helps you.

## The worker stopped

**What you see:** `/readyz` answers 503 with `"problem":"worker"`, about two minutes after the worker stopped. The same happens when the clock of the worker is more than two minutes ahead: then the log of the server says "in the future", and you correct the clock. People still see their earlier lists, but no new emails arrive.

1. See why it stopped: `open-requests logs --tail 20 worker`. When a setting is wrong, the log names it. Correct it in `settings.env`.
2. Start it: `open-requests up --detach --wait`
3. Ask `/readyz` again. It answers 200 within a minute. Emails that came in the meantime are fetched by themselves.

Docker starts the worker again after a crash and after a restart of the computer. It does not when somebody stopped it by hand.

## The checks are late

**What you see:** `/readyz` answers 503 with `"problem":"late-checks"`. The worker runs, but a check has waited for more than three times `CHECK_EVERY_MINUTES`.

1. Look for a reason: `open-requests logs --tail 50 worker`. When Google is slow or refuses, see [Google refuses](#google-refuses).
2. Without another reason there are too many people for one worker. Set a higher `CHECK_EVERY_MINUTES` in `settings.env`, for example `30`.
3. Use the new setting: `open-requests up --detach --wait`

## The database is full

**What you see:** `/readyz` answers 503 with `"problem":"database"`. The log of the worker holds the code `53100`. The log of the database says "No space left on device". `open-requests ps` can still call the database healthy.

1. See how full the disk is: `open-requests exec database df -h /var/lib/postgresql/data`
2. Make room **outside** of the database: move old backups to another disk, or make the disk larger. **Never delete a file in the folder of the database,** also not in `pg_wal`. That destroys it.
3. Ask `/readyz` again. The page and the worker go on by themselves within a minute.
4. See what uses the room:

   ```bash
   open-requests exec database psql -U open_requests -c "select relname, pg_size_pretty(pg_total_relation_size(relid)) from pg_statio_user_tables order by pg_total_relation_size(relid) desc limit 5"
   ```

5. To keep less from now on, set a lower `KEEP_EMAILS_DAYS`, at least 31, and run `open-requests up --detach --wait`. The worker deletes every conversation whose last email is older, when it starts. A conversation that waits for an answer stays until then, also when Gmail does not list it any more. The database uses the room again for new emails, but the disk does not look emptier.

## Google refuses

**What you see:** the page says that new emails cannot be checked, and the log of the worker says `The check ... failed` with one of these words:

| Word in the log | What it means | What to do |
| --- | --- | --- |
| `unreachable` | Google did not answer, or answered in an unknown way | Wait. The tool tries again after 1, 2, 4, 8 and 16 minutes, and then at the usual time. If it stays: can this computer reach the internet? |
| `too-fast` | Too many requests in a short time | Wait. The tool goes on by itself |
| `sign-in` | The permission of this one person ended. While the Google project is in Testing, that happens every 7 days | The person signs in again |
| `client` | Google does not accept `GOOGLE_CLIENT_ID` or the client secret | Compare both with the client in the Google Cloud console. Correct them, then run the command below |
| `disabled` | The Gmail API is turned off | Turn it on in the Google Cloud console, under APIs & Services, Library |
| `firm` | The administrator of your Google Workspace does not allow the tool | Ask the administrator |

When a person cannot even sign in and Google shows `redirect_uri_mismatch`, the client at Google needs exactly this address: your `PUBLIC_ADDRESS` with `/api/sign-in/answer` behind it.

After a change of `google-client-secret`, the programs must read it again:

```bash
open-requests up --detach --wait --force-recreate server worker
```

After `client`, `disabled` and `firm` the checks of a person start again when that person chooses "Check for new email" or signs in.

## The token key leaked

The token key seals the permission to read Gmail. Somebody who has the key **and** the database or a backup can read the Gmail of everybody who signed in. **A new key alone does not help,** because the old permissions still count at Google. Keep this order:

1. Tell everybody to choose "Delete my emails and sign out" in the menu. Whoever cannot do that removes the tool in [their Google Account](https://myaccount.google.com/linkedapps). This ends the permission at Google. It also deletes their choices here.
2. In the Google Cloud console, open Clients in Google Auth platform. Make a new client secret and delete the old one.
3. Write the new client secret and a new key into the files. The first command waits: paste the secret, press Enter, then Control and D.

   ```bash
   cd ~/open-requests/secrets
   chmod u+w google-client-secret token-key
   cat > google-client-secret
   openssl rand -base64 32 > token-key
   chmod 444 google-client-secret token-key
   cd -
   open-requests up --detach --wait --force-recreate server worker
   ```

4. Everybody signs in again. Google asks each person for the permission again.
5. Delete the old backups, because the old key still opens the permissions in them. Then make a new one: `vp run backup`

When the key did not leak and you only want another one, steps 3 to 5 are enough, without the new client secret. Everybody must sign in again then too.

## A database password leaked

Whoever could read a password file could read the token key beside it. **Then do [the steps for the token key](#the-token-key-leaked) too.**

**Always change the password,** also when only the password leaked. Another computer cannot reach the database. But on a computer with Linux, every program on it can reach the containers, and with the password it can read all emails. Change both passwords at once:

```bash
cd ~/open-requests/secrets
chmod u+w database-password program-password database-url program-database-url
openssl rand -hex 24 > database-password
openssl rand -hex 24 > program-password
echo "postgres://open_requests:$(cat database-password)@database/open_requests?sslmode=verify-full&sslrootcert=/certificate/database.crt" > database-url
echo "postgres://open_requests_program:$(cat program-password)@database/open_requests?sslmode=verify-full&sslrootcert=/certificate/database.crt" > program-database-url
chmod 444 *
cd -
echo "alter role open_requests password '$(cat ~/open-requests/secrets/database-password)'" | open-requests exec -T database psql -U open_requests
open-requests up --detach --wait --force-recreate migrate rights server worker
```

The line before the last must answer `ALTER ROLE`. Then ask `/readyz`. It answers 200 within a minute. Nobody must sign in again.

## A backup must be restored

**What you lose:** everything since the backup. New emails are fetched again from Gmail. The choices that people made since then are gone.

1. Check that the newest backup can be read: `vp run backup-check`. It must say "can be restored". It names the file and says how old it is. When it says that a newer backup was not finished, delete the files with that name and run it again.
2. When the database still runs, keep its present state too: `vp run backup`. Then use the file from step 1, not the newest one.
3. Stop the programs that write: `open-requests stop server worker`
4. Replace the database. **This deletes what is in it now.** Put the name of your file into the last line:

   ```bash
   open-requests exec -T database dropdb -U open_requests --force open_requests
   open-requests exec -T database createdb -U open_requests open_requests
   open-requests exec -T database pg_restore -U open_requests --dbname open_requests --exit-on-error --no-owner < /var/backups/open-requests/open-requests-2026-12-29T02-15-00Z.dump
   ```

   None of the three prints anything when it works.
5. End the sessions that came back: `vp run after-restore`. **Do not leave this out.** The backup also holds the sessions of its day. Somebody who signed out since then, for example on a computer that other people use, would be signed in there again. Everybody signs in again after this step. The permission at Google stays, so Google does not ask for it again.
6. Start everything: `open-requests up --detach --wait`
7. Ask `/readyz`. It can answer 503 with `late-checks` for some minutes, because every check is late after a restore. Then it answers 200. Open the page and look at your own list.
8. **Tell the people who deleted their emails since the backup.** Their emails are back, and they must delete them again. The permission at Google is not back.

**On a new computer,** set up the tool first, with the token key that you kept apart, and start it once. Then begin with step 3. With another token key everything works too, but everybody must sign in again.

## A new version is installed

The page cannot be used for some minutes. Tell people before.

1. Stop the programs that write: `open-requests stop server worker`
2. Make a backup and check it: `vp run backup`, then `vp run backup-check`
3. Get the new version: `git pull`, then `vp install`
4. Build and start it: `open-requests up --build --detach --wait`. The tables are changed first, and the page and the worker start only when that worked.
5. See what happened to the tables: `open-requests logs migrate`. The last line says that the database is up to date.
6. Ask `/readyz`. It answers 200.

**When step 4 fails,** the tables stay as they were, because all changes are made together or not at all. Read `open-requests logs migrate`.

**To go back to the old version** after the tables were changed, get the old version with `git checkout`, build it as in step 4, and [restore the backup](#a-backup-must-be-restored) of step 2. The old version refuses the new tables and does not start.

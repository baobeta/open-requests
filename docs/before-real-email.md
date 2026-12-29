# Before real email is used

- [ ] The firm's IT and data protection contacts have approved it in writing.
- [x] Claude passes the blind test in [the plan](plans/2026-12-27-open-requests-prototype.md): at least 95% of open questions caught, under 20% false alarms. Repeat it with a new hidden set after every change to the instructions or the model, and after a change to the answer check that could hide more questions.
- [ ] Client emails are processed in the EU, under a contract that covers personal data. The direct Claude API used here is only for invented emails, so leave out the setting `FINDER` until this is done.
- [ ] The same is agreed for the drafts: `vp run agent` sends whole emails and project files to Claude, and so does the MCP server through Claude Code or Claude Desktop.
- [ ] The agent passes its test in [its plan](plans/2026-12-27-open-requests-agent.md). Repeat it after every change to its instructions or model.
- [ ] It is agreed who may see the list and the drafts, and how long emails, results, drafts and saved choices are kept. `KEEP_EMAILS_DAYS` fits to that. It deletes only emails and results. Nothing deletes the choices, the address and the sealed permission of a person who stopped signing in: see [Delete everything](gmail.md#delete-everything).
- [ ] The disk of every computer with `data/` is encrypted, and so is the disk of the Postgres server. This tool only seals the Gmail permissions. Emails, addresses, drafts, choices and results are readable text in `data/database` or on the server. The folder `data/mail` of an earlier version is deleted.
- [ ] Backups of `data/` and of the server are encrypted too, and the same people may open them. `vp run backup` does not encrypt: the disk with `BACKUP_FOLDER` must be.
- [ ] It is agreed for how long backups are kept, and somebody deletes the old ones. A backup still holds the emails that people deleted.
- [ ] A backup was made and `vp run backup-check` said that it can be restored.
- [ ] `TOKEN_KEY` is kept apart from the database and from its backups. For a team this is the file `token-key`, and only the person who runs the tool can open its folder. Whoever has the database and the key can read the Gmail of everybody who signed in.
- [ ] Google has verified the project, or the firm runs it as an internal app of its own Google Workspace. In Testing, only the test users can sign in, and the permission ends after 7 days.
- [ ] It is known who can read the database. In `data/database` it is your user account and the administrators of the computer. On a server it is everybody who can open that database. While the page runs, every user of the same computer can open it. With `--mailbox gmail` it asks for a sign-in, but at an address with `http` this does not protect you from other users of the same computer: a program of theirs can receive the cookie of your session and read your list with it. So nobody else uses the computer, or the page has an address with `https`, as in [Run it for a team](operations.md). Without `--mailbox gmail` there is no sign-in, and the page shows only invented emails.
- [ ] For a team, somebody watches `/readyz` and has read [When something goes wrong](operations.md#when-something-goes-wrong). Whoever may use Docker on that computer can read all emails, so it is known who that is.
- [ ] The folder of the database is not in a shared or synchronized folder, such as a network drive or a cloud folder.
- [ ] No real email, name, address or key is in this repository, in tests or in `apps/cli/results/`. `vp run score` and `vp run agent-score` write texts to `apps/cli/results/`, so never use them with real email.
- [ ] The setting `FIRM_DOMAIN` is the firm's real email domain. Without it, every colleague counts as outside.
- [ ] A few project managers have compared the list with their own mailboxes, because invented emails cannot show how it does on real ones.

# The store

`src/tables.ts` is the only description of the tables. The files in `migrations/` are generated from it. They are the steps that bring a database up to date.

| Database | Who runs the missing steps |
| --- | --- |
| A Postgres server | Only `vp run migrate`. The page, the worker and the other commands check when they open the database, and refuse one that is behind or ahead. While it runs, the command holds a lock in the database, so a second one waits and then finds nothing to do |
| A folder | Every program, when it opens the folder. Only one program can have it open, so nobody else can be in the way |

A program refuses a database that is newer than itself, on a server and in a folder. So stop the page and the worker before you migrate, and restore the backup from before the update to go back to an older version. [When something goes wrong](../../docs/operations.md#a-new-version-is-installed) has the steps.

To change a table:

1. Change `src/tables.ts`.
2. In the root of the repository, run `vp run @open-requests/store#generate-migrations --name what_changes`. It needs no database.
3. Read the new file in `migrations/`, and commit it together with `src/tables.ts`.
4. Run `vp run store-check`. It needs Docker.

Never edit a generated file, and never change one that somebody already ran. Generate a new one.

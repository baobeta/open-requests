# The store

`src/tables.ts` is the only description of the tables. The files in `migrations/` are generated from it, and every program runs the missing ones when it opens the database.

To change a table:

1. Change `src/tables.ts`.
2. In the root of the repository, run `vp run @open-requests/store#generate-migrations --name what_changes`. It needs no database.
   **Before the first migration that changes rows, guard `migrateServer` in `src/openDatabase.ts`,** so that only one program migrates at a time. Drizzle takes no lock. When two programs start together, the slower one tries again, and a migration that only changes rows could then run twice. New tables and columns are safe, because Postgres refuses them the second time.
3. Read the new file in `migrations/`, and commit it together with `src/tables.ts`.
4. Run `vp run store-check`. It needs Docker.

Never edit a generated file, and never change one that somebody already ran. Generate a new one.

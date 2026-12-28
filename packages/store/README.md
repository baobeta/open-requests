# The store

`src/tables.ts` is the only description of the tables. The files in `migrations/` are generated from it, and every program runs the missing ones when it opens the database.

To change a table:

1. Change `src/tables.ts`.
2. In the root of the repository, run `vp run @open-requests/store#generate-migrations --name what_changes`. It needs no database.
3. Read the new file in `migrations/`, and commit it together with `src/tables.ts`.
4. Run `vp run store-check`. It needs Docker.

Never edit a generated file, and never change one that somebody already ran. Generate a new one.

# Docs without merge conflicts

2026-12-28. Konstantin.

Almost every pull request had conflicts in the docs, although the code was fine. All of them wrote in the same places: the test count in `CLAUDE.md` (25 commits changed that one line), the top of `docs/decisions.md`, and neighbouring rows of the tables in `README.md`.

- **Every decision is its own file** in this folder: `YYYY-MM-DD-short-name.md`, with a title, the date, who built it, and the reasons. Nobody edits a shared list. The older decisions stay in `docs/decisions.md`.
- **The test count is gone** from `CLAUDE.md`. The test commands print it.
- **`README.md` and `CLAUDE.md` change only when no other pull request is open.** Otherwise the author writes what has to change under "Docs to update" in the decision file, and the next docs change takes it over.
- **Not chosen:** telling Git to keep both sides by itself (`merge=union`). It can leave the same row in a table twice without anybody noticing.
- **What can still conflict:** two people changing the same lines of code. That should be looked at by a person. *(Active)*

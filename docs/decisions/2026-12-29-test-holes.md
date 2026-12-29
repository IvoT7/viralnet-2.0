# Closing the holes in the test suite

2026-12-29. Built by Konstantin. CI and the engine are Ivo's parts, so he should look at those changes closely.

Coverage only says that a line was run, not that a test would notice a mistake in it. So we changed the code on purpose in more than two thousand places of the engine and the server (mutation testing with Stryker, in a copy of the repo) and looked at which mistakes no test noticed. We also checked every requirement of the specification for a test.

**Bugs this found, now fixed**

- **Moves were missing in saved multiplayer games.** Everything that happened before the database answered for the first time was lost, and the first vote count of audience mode always was. `GameRecorder` now saves the moves in order and waits for the database, and the game never waits.
- **One request could keep the server busy for 30 seconds.** A scenario could have any number of measures, and a guest may run it on the server. Now a scenario on the server has at most 50 measures, and a visitor can save and run 30 scenarios a minute.
- **The home page was up to 65 pixels too wide on phones.** The old test used a phone mode in which the browser zooms out until the page fits, so it could never fail.
- **With little money, audience mode lost all its measures.** Each measure was only compared with its own price, so all of them started and the country was bankrupt the next day. Now the most popular ones start and the others wait, as it was planned.
- **A name made only of spaces** went through the forms and was refused by the server with a general message.

**What we have now**

- **Saved games play out the same** (`saved-games.spec.ts` in the engine). The leaderboard keeps only the moves, so a change in the rules makes old games impossible to watch and changes the daily challenge of every day. When you change the rules on purpose, write the new numbers there and say it in the pull request.
- **The exact rules** (`rules.spec.ts` in the engine) and **the exact limits of every form** (`limits.spec.ts` in the server): the last value that is allowed and the first that is not.
- **Every requirement has a test.** The name of a test group carries the id, like `Leaderboard (FR-10)`. `scripts/requirements.mjs` makes a table for the summary page of each CI run and fails when a requirement has no test.
- **Every text is used and exists in both languages** (`scripts/check-i18n.mjs`). Angular doesn't notice a mistake in a dictionary key inside a template.
- **The migrations match the schema** (`db:check`). Before, a change in `schema.prisma` without a migration would only fail on the live site.
- **The finished production build is opened in a browser** (`e2e:build`), because the other browser tests use the dev server.
- **Every page on five screen sizes** (`layout.e2e.ts`).
- **Coverage of the lines:** engine 99%, server 98%, web 95% (before: 99%, 98%, 84%). The lower limits went up with it.

**What stays without a test, on purpose**

- How the 3D map looks. The tests check the data it gets and what a click does, not the pixels.
- Real phones, and thirty of them on one Wi-Fi. We try that by hand before a demo.
- Mutation testing doesn't run in CI: it takes too long for every pull request. *(Active)*

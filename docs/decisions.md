# Decisions

Every important decision about ViralNet 2.0, newest first. Add a row whenever the team decides something that changes the plan, the stack or the scope — whether it was decided in a meeting, in Claude Code or in the Claude Project chat.

Format: **date — decision.** Why. *(Status)*

---

### 2026-12-28 — Virus vs Ministry against the computer
Built by Konstantin. The game needed two people with accounts, so somebody who opened the site alone could not try it.
- **The computer plays by the same rules.** It runs on the server (`multiplayer/computer.ts`), sees the same game as a person and sends its moves through the same checks. It follows simple rules, with no AI service behind it.
- **No account needed.** A guest's game is not saved and ends when they leave. Guests can use at most 40 of the 100 rooms, so they can't lock out the others.
- **The difficulty means how hard it is for you.** The computer decides every 12, 6 or 2 days, and the Virus mutates sooner on a harder level. When you play the Virus, "hard" gives the Ministry the big budget and "easy" the small one. The numbers come from simulated games between different ways of playing.
- **Games against the computer are on the profile, but don't count for the achievement** "win a Virus vs Ministry game".
- **Changed for everybody: when the government falls, the Virus wins.** The Ministry could switch everything on, lose all trust around day 48 and win every time with about 619 points, because the game ended early with few deaths. It gets half of its score now.
- **Known limit:** with measles and Disease X the Ministry can almost never win. The form says so. Changing it would mean changing the diseases or the measures for all modes.
- **A lost connection:** players with an account and spectators come back into the game by themselves. *(Active)*

### 2026-12-28 — The website moves from Netlify to Render, next to the API
- **Why:** Netlify's free plan gives 300 credits a month and every live update costs 15, so about 20 updates. We merged 21 pull requests in 10 days, the credits ran out on 27 December, and the live site stayed on PR 20 while `master` was at PR 23. New credits come only in the middle of January.
- **Choice (Ivo):** a free static site on Ivo's Render account, in the same `render.yaml` as the API. Render has no price per update: the free workspace has 500 build minutes a month, and one build takes a minute or two. The new address is https://viralnet-mk.onrender.com.
- **Not chosen:** a new Netlify site on Konstantin's account (the same 300 credits, so the same problem again), paying Netlify ($9 a month), and waiting for January.
- **The website does not sleep.** Only the API does, because the website is static files on Render's CDN.
- **The old address** https://viralnet-mk.netlify.app stays online and may still call the API, so old links and QR codes keep working, but it can show an older version. *(Active)*

### 2026-12-27 — Account settings
Built by Konstantin. Until now nobody could change their name or password, or delete their account.
- **`/profile/settings`** has three forms: the name, the password, and deleting the account. The last two ask for the current password, so nobody can do it on a computer you left open.
- **A new password logs out all other devices.** Tokens last 7 days, so changing the password did not help when somebody else had one. `users.token_version` goes up with every new password, and a token with an older version stops working. Tokens from before this count as version 0, so nobody is logged out by the update.
- **The server now looks the account up on every request with a login** (one lookup by id). A deleted account is out at once too, and `RolesGuard` uses the same answer instead of its own lookup.
- **Deleting an account** also deletes its games, scores and achievements. Saved scenarios stay without an owner, because other people may have the link. In a multiplayer game the other player keeps the game against "a deleted player". The only admin can't delete their account.
- **Not done:** changing the email, and "forgot password". Both need the server to send emails.
- **Browser tests:** games there last longer now (about 45 and 20 seconds). A Virus vs Ministry game had ended on a slow GitHub computer before the checks of the running game were done. *(Active)*

### 2026-12-27 — Version 1.1
- **What is new since 1.0:** audience mode, the daily challenge, multiplayer games on the profile with two new achievements, and a Virus side that can be played with a keyboard.
- **Why a new version:** 1.0 was already released without them. The footer and the root `package.json` say 1.1.
- **What is still not in it:** all 80 municipalities on the map, and a test of audience mode with real phones in a real room. *(Active)*

### 2026-12-27 — Multiplayer games on the profile
Built by Konstantin.
- **`GET /api/multiplayer/mine`** reads the games that were already saved in `game_sessions`, `game_players` and `game_events`, so old games show up too and the database did not change. The profile shows the result and the opponent for Virus vs Ministry, and the most voters in one count for audience mode.
- **Audience games are only on the host's profile,** because the mayors play without an account.
- **Only finished games count.** A game that was stopped by a server restart stays "running" in the table and is not shown.
- **Two new achievements:** win a Virus vs Ministry game, and host an audience game with at least 10 voters. They appear on the profile, not as a message at the end of the game, because the server saves the result a moment after it shows it.
- **The admin overview** has a tile for multiplayer games. *(Active)*

### 2026-12-27 — Diseases from the admin page can be played
Built by Konstantin. An admin could already add a disease (FR-16), but no game offered it.
- **Where:** the Command Center, Virus vs Ministry and audience mode. `GET /api/pathogens` now returns the engine presets first and then the added ones. The web shows the presets at once and adds the others when the server answers (`core/api/diseases.ts`), so the Command Center still works without a server.
- **New column `pathogens.infectious_days`:** the model needs it, and the table only had β, incubation and IFR. Diseases that were added before it get 7 days. The admin form shows R₀ = β × infectious period while you type.
- **Not on the leaderboard.** An admin could add a very easy disease, or change one between a game and its replay. The start screen and the end report say so, and the server refuses such games as before. The daily challenge uses only presets too.
- **A room keeps its own copy of the disease,** so editing or deleting it on the admin page can't change a game that is open. If it is deleted, the game is saved without a disease.
- **The waiting room shows the disease,** because the second player could not see what the host chose.
- **Not done:** the Lab still offers only the presets. That is Ivo's module; `Diseases` can be used there as it is. *(Active)*

### 2026-12-27 — Daily challenge on the leaderboard
Built by Konstantin.
- **Why:** on the normal leaderboard the browser picks the seed, so somebody can try many games and submit only an easy outbreak. In the daily challenge everybody gets the same disease, city, difficulty (normal) and seed, so only the decisions count.
- **Everything follows from the date** (engine `daily.ts`), so the browser and the server work it out on their own and nobody has to prepare challenges. A new one starts at midnight in Macedonia.
- **No new column in the database.** A daily game is a normal game that has the setup and seed of that day; the server looks for those. It also counts on the normal leaderboard. A game started before midnight and submitted after it counts for yesterday.
- **Trying again is allowed and the best game counts.** We can't stop somebody from practising, but everybody can practise the same outbreak. The rule that makes the challenge is public in the code, so tomorrow's can be worked out too; for this project that is fine.
- **Without the flu:** in our test games its outbreak sometimes died out by itself, and then everybody would get 1000 points. *(Active)*

### 2026-12-27 — Audience mode: a whole room votes from their phones
Built by Konstantin. It comes after version 1.0.
- **Everyone decides together.** Each phone is the mayor of one of the 20 cities, but measures count for the whole country, as in the solo game. The votes are counted at the start and every 10 days; a measure is on when more than half of the people who voted support it. If the budget can't pay for everything, the most popular measures go first. If nobody votes, nothing changes.
- **No accounts and no names on phones.** Joining takes one scan and one tap, we store nothing about the people in the room, and nobody can put a rude name on the projector. The host needs a login.
- **One browser is one mayor.** The phone keeps a random id, so a reload or a locked screen gives the same seat and votes back. Somebody who opens a private tab can vote twice; for a classroom game that is fine.
- **Two separate pages.** `/audience` is the big screen with the 3D map; `/audience/:code` is the phone page and doesn't load the map, so it opens fast on mobile data.
- **Same structure as Virus vs Ministry:** Socket.IO, the server runs the game, rooms live in memory (a restart ends them), finished games are saved in `game_sessions` with mode `audience`. At most 20 rooms and 200 mayors per room. One day lasts a second, so a game takes about three minutes.
- **`uqr` for the QR code:** small, MIT, no dependencies.
- **Fixed on the way:** a logged-in player could be told to log in when they created a multiplayer room right after connecting to a slow database. Both gateways now wait for the login check before they answer.
- **Not done:** a test with real phones in a real room. *(Active)*

### 2026-12-27 — The Virus can be played without the map
Built by Konstantin. The Virus could only choose a city by clicking the 3D map, so nobody could play it with a keyboard or a screen reader. There is now a list of cities next to the map, and both always show the same city. The winner moved to the top of the page, because it was easy to miss at the bottom. A browser test plays a whole game with two players, the Virus only with a keyboard, and checks the running game and the result with axe. This closes the gap listed under version 1.0. *(Active)*

### 2026-12-26 — Version 1.0
- **What is in it:** the Command Center, Simulation Lab, real data, Virus vs Ministry multiplayer, accounts with a profile, leaderboard and admin. The footer says "Version 1.0" instead of "Demo version 0.1".
- **What is not in it:** audience mode, all 80 municipalities on the map and accessibility checks of a running multiplayer game.
- **Accessibility of the Command Center:** axe now also checks a running game (whole country and one city) and the end report. The tests play the same game every time (fixed seed, short days). They found three problems, all fixed: low contrast on the news label, low contrast under "Lives saved" in the light theme, and no main heading while playing. *(Active)*

### 2026-12-26 — Official 2021 census populations for the 20 cities (FR-08)
Built by Konstantin.
- **Source:** State Statistical Office, table T-01, total resident population by municipality (`https://www.stat.gov.mk/xls/2022/2.1.22.10-mk-en.xlsx`). The old numbers were the same census, rounded. Skopje is the whole City of Skopje (526,502).
- **Still 20 cities, not all 80 municipalities.** These 20 have 1,388,760 people, 76% of the country. The others are mostly small, and 80 columns and labels would make the map hard to read, above all on a phone.
- **Travel links stay an estimate** (bigger and closer cities exchange more people).
- **Effect on the game:** very small, but a game with the same seed no longer gives exactly the same numbers as before. Scores already on the leaderboard stay as they are. The API updates its regions table by itself on the next start. *(Active)*

### 2026-12-23 — Virus vs Ministry multiplayer over Socket.IO (FR-11, FR-12, FR-13)
Built by Konstantin.
- **The server is the referee.** It runs the game with the shared engine, one day every 0.7 s (about two minutes a game), checks every move and sends the new state to everyone in the room. Browsers only send moves. This is the "server runs the simulation" from the spec.
- **Game rules (engine `versus.ts`).** The Ministry has the solo game's 9 measures. The Virus earns spread points every day (1 + 1 per 500 new infections, at most 8) and spends them: an outbreak of 30 cases in any city for 12 points, or a mutation it chooses for 40 points (from day 20, each kind once); it starts with 15 points, enough for one outbreak. Random mutations are off in a versus game. Ministry score = the solo game's score, Virus score = 1000 − that, a tie goes to the Ministry. These numbers are a first balance and can be tuned.
- **Socket.IO, namespace `/versus`,** with Nest's own gateway packages. The JWT goes in the handshake; playing needs a login, watching does not. The socket accepts the same websites as the REST API (checked when it connects, so `CORS_ORIGINS` from `.env` works locally) and at most 20 messages per 5 s per socket.
- **Rooms live in memory.** A game is two minutes and the API runs as one instance, so a database or Redis for live rooms isn't needed now. A restart ends running games. Every game is still saved in the tables that were already in the schema: `game_sessions` (mode `versus`), `game_players` (side, final score), `game_events` (one row per move).
- **Lobby:** a logged-in player creates a room with a 5-letter code (letters that can't be confused, no I or O) and picks a side; the other player joins with the code or `/multiplayer?code=…`; the creator starts. A player who loses the connection gets their seat back by joining again.
- **Not done:** audience mode (Phase 3, QR + voting from phones; built on 2026-12-27, see above) and a versus history on the profile (also built on 2026-12-27). *(Active)*

### 2026-12-23 — The escape variant really takes vaccine protection away (FR-09)
Built by Konstantin, following the plan in CLAUDE.md.
- **Vaccine efficacy in the daily step:** vaccination still reaches the same share of susceptible people each day, but only `vaccineEfficacy` of them become immune (`immune = binomial(vaccinated, efficacy)`); the others stay in S. The game passes its efficacy to the step instead of slowing vaccination down.
- **When the escape variant appears**, about half of each city's vaccinated people (V, counted inside R) go back to S, drawn with the mutations' own random stream. The news and the variant panel say how many. In a test game: day 153, about 470,000 vaccinated, 235,000 lost their protection.
- **People who recovered from the virus keep their protection.** The plan left this open ("decide as a team"); I left it out because the variant is about the vaccine, and taking immunity from recovered people as well would make a late escape variant hit very hard.
- **No change for other games:** with full efficacy, and with nobody vaccinated, no extra random numbers are drawn. Checked on 8 games with vaccination: the 6 without an escape variant give identical results, so their leaderboard replays still match. The do-nothing baseline has no vaccination, so "lives saved" stays fair. *(Active)*

### 2026-12-23 — Admin panel: roles, diseases, regions and activity (FR-16, FR-17, FR-18)
Built by Konstantin.
- **Roles (FR-17):** `PATCH /api/users/:id/role`. Admins can't change their own role, so there is always one admin. **`RolesGuard` now reads the current role from the users table** instead of trusting the role in the JWT: tokens last 7 days, and an admin whose role was taken away would otherwise keep it that long. One extra lookup, only on admin routes.
- **Diseases and regions (FR-16):** `/api/admin/pathogens` and `/api/admin/regions`, each with a store (PostgreSQL or memory) and contract tests. The engine's presets and the 20 cities are listed but **read-only**: the API writes them again on every start, and the game and the Lab rely on them. Rows an admin adds (pathogen slug `custom-…`, region without slug) can be edited and deleted, and the start-up sync never touches them. The public `GET /api/pathogens` was unchanged then, so the Lab and the game used only the presets (the games offer the added ones since 2026-12-27); offering admin diseases in the Lab would be a change in Ivo's module.
- **Activity (FR-18):** `GET /api/admin/activity` counts users (and admins), saved scenarios, server runs, games and achievements, and how many of each were added in the last 7 days. It is built from the stores, so it works with PostgreSQL and in memory alike.
- On the page, diseases and regions are two small components with typed reactive forms; the admin page only puts them together.
- **Browser tests:** the logged-in accessibility checks now get their accounts from `e2e/global-setup.ts`, made once before the tests. Each worker making its own went over the register rate limit on computers with many cores. The check also found that `.badge-good` was just under 4.5:1 in the light theme; it is a little darker there now (`styles.css`). *(Active)*

### 2026-12-23 — Profile history and achievements (FR-02)
Built by Konstantin.
- **History on the profile:** your Command Center games (new `GET /api/leaderboard/mine`, every game, not only the best) and, for each saved scenario, its server runs from `simulation_runs` (the existing `GET /api/scenarios/:id/runs`, loaded only when you open that scenario).
- **8 achievements**, worked out from your submitted games and saved scenarios: first game, outbreak stopped, grade S, A or better on hard, 1,000 lives saved in one game, every disease played, first scenario, five scenarios. The rules are in `apps/server/src/achievements/achievements.ts`; the names are synced into `achievements` on start (like pathogens) and what you earned goes in `user_achievements` with the date. Both tables were already in the schema.
- **Checked when asked, not on every event.** `GET /api/achievements/mine` looks at your games and scenarios, saves the new ones and marks them `isNew`. Why: the scenarios belong to Ivo's module, and this way neither the Lab nor the scenarios API had to change. The end screen asks right after a game is submitted and shows a toast for each new achievement. Trade-off: a scenario achievement gets its date when you next open the profile or finish a game, not the moment you saved the scenario.
- Only games played through the leaderboard count, because those are the ones the server has replayed. *(Active)*

### 2026-12-23 — The Command Center follows the light theme too (NFR-03)
Built by Konstantin, following the plan from 2026-12-21.
- `command.css` uses the shared tokens instead of about 30 dark-only colours. The red and green tints, the yellow budget bar and the red news label stay, because they work on both backgrounds.
- The deck.gl map draws on a WebGL canvas, so it gets its colours from a `MAP_COLORS` table in `core/theme.ts` (one set per theme) and reads the theme on every frame. The dark set is exactly the old map. In the light set Macedonia is a light blue-grey, because the map's lighting makes the raised country brighter than its colour and a near-white one came out flat white. The city columns keep their blue → red colours in both themes.
- The small charts and the big grade letter on the end screen take their colours from the theme as well (a cyan B or amber C on white was hard to read).
- `ColorScheme.forceDark` and `effective` are removed, because nothing else used them. The landing hero still stays dark with `.theme-dark`.
- The start screen is now part of the axe checks. In light, small `.faint` text in the Command Center gets `--text-2` instead of `--text-3` (4.5:1 contrast); the dark look is unchanged. The check is marked slow, because the 3D map keeps drawing behind the dialog and axe needs more time when many tests run at once. *(Active)*

### 2026-12-23 — Leaderboard: the server replays every game, scores go in their own table (FR-10)
Built by Konstantin.
- **The browser never sends a score.** It sends the setup (disease, starting city, difficulty), the seed and the moves (`{ day, policyId }`, each accepted toggle in order). The server replays the game with the engine's `replayGame` and saves the score it gets itself. A move the game would refuse makes the whole game invalid (400). Checked in the browser: the end screen showed 788 and the server saved 788.
- **A separate `leaderboard_entries` table**, not the `game_sessions` + `game_players` + `game_events` tables. Why: one row per game (with the moves as JSONB, so it can be replayed again) keeps the list query to one table and one sort. The game tables stay for multiplayer (Phase 3), where sessions, sides and live moves fit them.
- **Each player's best game per difficulty**, sorted by score, then fewer deaths, then the earlier game. Submitting needs a login and is rate limited (20 a minute).
- **Not done: a daily challenge.** The browser still picks the seed, so a player could try many seeds offline and submit only an easy outbreak. A daily challenge (same seed, disease and city for everyone, seed from the date) would close that and make scores fairer. Left out of version 1.0. *(Built on 2026-12-27, see above.)*
- While testing the page logged in, axe found that the account link in the top bar said "My profile" while it showed the user's name. It now shows the name and adds "My profile" for screen readers (`.sr-only`). *(Active)*

### 2026-12-22 — Konstantin builds his own missing parts; what isn't ready stays out of version 1.0
Still missing from the specification: leaderboard (FR-10), multiplayer (FR-11–13), the admin panel (FR-16–18), and run history + achievements on the profile (FR-02), all in Konstantin's modules. Ivo chose that **Konstantin builds them**, over splitting them or having Claude build them for him. Why: it keeps the 2026-12-21 deal, so the professor can see clearly who built what. Anything not ready by the goal date (2026-12-23, evening) stays out of version 1.0. A suggested order is at the top of CLAUDE.md §9. *(Active)*

### 2026-12-22 — No official deadline and no presentation; our own goal is 23 December
Ivo: the course has given no deadline and there is no presentation. He wants the project finished by **Wednesday 2026-12-23, in the evening**. The approved specification (§10) still mentions a live demo and a presentation at the end, so the plan for one stays in CLAUDE.md §9 in case the professor asks. *(Active)*

### 2026-12-21 — Browser tests with Playwright, run in CI (NFR: Playwright)
- **Playwright** (Chromium) tests in `apps/web/e2e/`: home, Lab, real data, light/dark theme, phone width (390 px), accounts (register → save → profile → logout) and accessibility. `npm run e2e` builds the API and runs them; CI runs them in a separate job ("Browser tests") on every push and PR, and keeps a report with screenshots and a trace when one fails.
- **Real API, no database:** Playwright starts the built API without `DATABASE_URL`, so it uses the in-memory stores (the same contract tests cover both). The browser tests check the pages and the browser ↔ API flow; the Prisma stores have their own database tests (`npm run test:db`). Why: no Docker or PostgreSQL needed on Windows or in CI for these tests.
- **Any console error fails a test** (our fixture in `e2e/fixtures.ts`). This caught a real problem: the router's first view transition was aborted on phone-size screens, so the router now skips the transition on the first page load.
- Only Chromium for now (fast, and what most visitors use); Firefox/WebKit can be added to the config later. *(Active)*

### 2026-12-21 — Later COVID waves: people already immune, and deaths against the model (FR-15, FR-03)
- In a later wave part of the population is already immune, so the growth of that wave gives **Rₜ**, not R₀. The engine now has `initialImmune` (people who start in R), and the estimate takes an `immune` share: **R₀ = Rₜ / (1 − immune)** and β the same way. The simulation of that wave starts with that many people immune, so it still grows exactly as fast as the real wave.
- **Suggested share:** cases reported before the wave ÷ the "share of infections reported" ÷ population, at most 90%. It is a rough guess (it ignores vaccination and waning immunity), so the page shows how it was computed and the visitor can change it with a slider. Example: Delta (summer 2021) gives Rₜ ≈ 3.5 and, with the suggested 34% immune, R₀ ≈ 5.3, close to the published average for Delta (about 5, Liu & Rocklöv 2021).
- **Deaths:** the engine now records daily deaths, and `/data` shows the model's weekly deaths (with an IFR slider, COVID-19's preset by default) against the reported deaths, with a short verdict. The model has no hospital overload or age groups, so it is a rough check, and the page says so.
- The Lab got the same "already immune" field (shared links, saved scenarios and the PDF keep it). *(Active)*

### 2026-12-21 — Accessibility pass: WCAG 2.2 AA, checked by axe in the browser tests
- Every page of Ivo's and the shared pages (home, Lab, /data) plus login/register now has **zero axe-core problems** (WCAG 2.0/2.1/2.2 A+AA and best practices), in both themes, on a computer and on a phone. `e2e/a11y.e2e.ts` keeps it that way in CI, and keyboard tests cover what axe cannot see.
- Fixes: the logo link lost its name on phones; "Skip to content" opened the home page (a plain `#main` link with `<base href="/">`), now it focuses the page; the Lab's disease choice works with arrow keys and is one Tab stop; sliders read out the shown value; measure buttons and day fields say which measure they belong to; contrast on the landing phone mock-up in the light theme; charts don't animate with reduced motion.
- Not covered yet: the Command Center in game (its start screen passes), `/profile`, `/admin` (Konstantin's pages; he can add them to the test's `PAGES` list). axe finds about half of all WCAG problems, so a manual check with a screen reader before the presentation is still worth doing. *(Active)*

### 2026-12-21 — The app says "Македонија" / "Macedonia", without "North"
Ivo's choice: all user-visible text, the API's country names, code comments and docs say **"Македонија"** (MK) and **"Macedonia"** (EN), never "Северна Македонија" / "North Macedonia". Only data keys from outside sources keep their own spelling, because code matches them exactly: Our World in Data's CSV `location` ("North Macedonia") and the Natural Earth map file (its name is never shown). The approved `docs/specification.md` is left as it was approved. *(Active)*

### 2026-12-21 — The Command Center gets a light version too, built by Konstantin
Every page switches between light and dark except `/command`, which looks out of place. Ivo decided that **Konstantin** builds the light version, because the Command Center is his module and the who-built-what split must stay clear for the professor. A step-by-step plan is in CLAUDE.md §9 ("Command: light theme"). If it is not done before the presentation, Ivo will raise it again. *(Done 2026-12-23, see above)*

### 2026-12-21 — Real COVID-19 data (M5, FR-14/15): a bundled Our World in Data file, and β from the growth rate
- **Source:** Our World in Data's cases/deaths file (WHO numbers), as the spec says. For Macedonia it is **weekly** (WHO reports on Sundays) and **final** (no updates since August 2024). The Macedonia rows are kept in the repo (`apps/server/data/covid/`, CC BY 4.0, credited on the page). Why a file in the repo and not a download on every start: the numbers no longer change, CI and tests work offline, and Render/Neon need no manual import step.
- **Import:** on start, if `covid_daily` has no rows for the country, the API imports the file (OWID's daily rows as they are; `deaths` = new deaths that day). An admin can import it again with `POST /api/covid/MKD/import` (an admin button can come with M6). The API serves weeks ending on Sunday.
- **β estimate (server, shared engine):** a straight line through ln(weekly cases) over the weeks when a wave grows gives the growth rate r. β is then taken from the engine's own daily SEIR model linearised at the start of an epidemic, so that a simulation with this β grows at exactly r; R₀ = β × infectious days (how the Lab defines R₀, so the number can go straight into the Lab). Considered: the textbook formula R₀ = (1 + r·T_inc)(1 + r·T_inf), which is close but would not make our discrete model reproduce the growth exactly; fitting the whole SEIR curve, which fails because real waves turn because of measures and behaviour, not because people run out.
- The page says that this is the R **of that moment** (with the measures and immunity of the time), not the R₀ of the original virus.
- **Simulation against reality:** the simulation starts at the first week of the wave with as many infected people as needed to produce the real number of cases, given a "share of infections reported" slider (nobody knows the true share; 25% by default). *(Active)*

### 2026-12-21 — Saved Lab scenarios also run on the server; regions filled from the engine
- After "Save to the server", the Lab asks the API to run the saved scenario (`POST /api/scenarios/:id/run`, kept in `simulation_runs`) and shows whether the server got **the same result** as the browser. Same seed + same engine = same epidemic; this shows it live and is what multiplayer will rely on.
- `regions` and `region_links` are filled from the engine's 20 cities on every start (like `pathogens` from the presets): beds = 1.2 per 1,000 people and daily travel = 2% of residents spread by the gravity model, the same numbers the game uses (`DEFAULT_BEDS_PER_1000`, `DEFAULT_MOBILITY`). New nullable `regions.slug` (engine city id); regions an admin adds later (FR-16) have none and are left alone. *(Active)*

### 2026-12-21 — Light/dark theme (NFR-03)
- **Dark stays the default** (the "mission control" look); the switch in the top bar remembers the choice (localStorage). A small script in `index.html` applies it before Angular starts, so a light page does not flash dark.
- Built on the CSS tokens in `styles.css` (`<html data-theme="light">` swaps them); charts take their colours from the theme. Rule from now on: **no hard-coded dark colours in page CSS**, use the tokens.
- The landing hero (the glowing simulation) and the **Command Center map stay dark** in both themes (`.theme-dark`, `ColorScheme.forceDark`). The Command Center is Konstantin's page: if he wants a light version, he can add it. *(Updated below: Command gets a light version too.)*

### 2026-12-21 — Each person builds only their own modules again
On 2026-12-18 Ivo had Claude build Konstantin's auth module (M1) so the team could move on. New deal from Ivo and Konstantin: **once API hosting (Phase 1, step 5) is finished, each person builds only their own parts** from CLAUDE.md §8. Ivo: engine, Lab, M5 real data, server base, database, CI/deploy. Konstantin: Command (incl. leaderboard FR-10 and vaccine escape), M4 multiplayer + audience mode, M1 auth & profiles, M6 admin. Why: the professor grades each person on their own modules, so each one must build (and be able to explain) their own. Both still review each other's PRs (`master` needs one approval, and nobody can approve their own PR). *(Active)*

### 2026-12-18 — API hosted on Render (free) with the database on Neon (free) (Phase 1, step 5)
- Ivo chose **Render + Neon** over Railway Hobby (~$5/month) and over postponing hosting: $0, no card, and CLAUDE.md already planned Render. Both in **Frankfurt** (closest to Skopje).
- **Why Neon, not Render Postgres:** free Render databases are deleted after 30 days; Neon's free plan does not expire (1 GB per project, sleeps after 5 min idle, wakes in under a second).
- **Trade-off:** the free Render API sleeps after 15 min without visitors and the next request waits ~1 min. Before a demo or the presentation, open `/api/health` first. If multiplayer (Phase 3) needs an always-on server, move to a paid plan then; that is Ivo's call.
- Everything is in `render.yaml` (Blueprint): build `npm ci --include=dev && npm run build:server`, start `npm run start:server` (migrations first, because Render's pre-deploy command is paid-only). Direct Neon connection string (pooling off) so Prisma migrations work.
- API settings for hosting: `CORS_ORIGINS` (live site + `*--viralnet-mk.netlify.app` previews). For the login rate limit we first used `TRUST_PROXY=3` (a number from other Render users' tests, not from Render's docs). Render and Cloudflare keep whatever the visitor puts in `X-Forwarded-For`, so a wrong hop count would let anyone fake their IP. We switched to Cloudflare's `CF-Connecting-IP` header (`CLIENT_IP_HEADER=cf-connecting-ip`), which Cloudflare sets itself and recommends over `X-Forwarded-For`.
- **Checked on the live API (2026-12-21):** after 10 wrong logins the 11th gets 429, even with a different fake `X-Forwarded-For` on every request, and a request with a fake `CF-Connecting-IP` is rejected by Cloudflare (403).
- **Correction:** an earlier test that seemed to show `TRUST_PROXY=3` could be bypassed was not valid. Claude's test machine gets a new outgoing IP for every new connection, so its requests looked like different visitors anyway. Test the limit over **one** connection. *(Active)*

### 2026-12-18 — Auth (FR-01) built now by Claude, at Ivo's request; Konstantin owns it
- Ivo decided not to wait for Konstantin: Claude wrote the first version of M1 auth so the team can move on. **Konstantin stays the owner** (CLAUDE.md §8): he reviews it in the PR, must be able to explain it, and builds the next parts (achievements, run history on the profile, role changes in admin). The PR says clearly which parts were generated.
- Server: `POST /auth/register`, `POST /auth/login` → `{ token, user }`, `GET /auth/me`. Passwords with **bcryptjs** (pure JS bcrypt, so Windows needs no C++ build tools), 10 rounds. **JWT** (`@nestjs/jwt`) for 7 days, secret from `JWT_SECRET` (required in production). Roles `user`/`admin`; `ADMIN_EMAILS` makes the first admins. Login/register are **rate limited** (10/min per IP, `@nestjs/throttler`). Same "Wrong email or password" for unknown email and wrong password.
- Logout is client-side (forget the token). No refresh tokens or server-side sessions yet; revisit if needed.
- Scenarios get an owner when saved while logged in. Owned scenarios: only owner/admin can delete. `GET /api/scenarios` (everyone's) became admin-only.
- One shared `PrismaClient` (`DatabaseModule`, token `PRISMA`, null without a database); every store picks Prisma or memory from it.
- Angular: `Auth` service (signals, token in localStorage), functional `authInterceptor` (adds the token only to our API), `authGuard` / `adminGuard` / `guestGuard`, `/login`, `/register`, `/profile` (`httpResource`), `/admin` (users list). Login UI shows only when an API is configured, so the Netlify demo is unchanged. *(Active)*

### 2026-12-18 — Lab saves to the server; PDF report with jsPDF (FR-07)
- **Save to server:** `POST /api/scenarios` with the disease preset (`pathogen`, linked to the `pathogens` table, which the server fills from the engine presets on start). The answer has a short `shareCode`; the link `/lab?id=CODE` opens it for anyone. The old `?s=` link (whole scenario in the URL) still works and needs no server.
- **"My scenarios"** is the list saved from this browser (localStorage) until login exists; then it becomes per user.
- **Server features only when an API is configured:** `src/environments/environment.ts` has `apiUrl: ''` for production, so the Netlify demo hides them until the server is hosted (Phase 1, step 5). `npm run dev` uses `http://localhost:3001/api` (API port is 3001, see CLAUDE.md §5).
- **PDF:** jsPDF, loaded lazily only when the button is pressed (~110 kB gzipped, not in the initial bundle). jsPDF's built-in fonts have no Cyrillic, so the Inter TTF files (SIL OFL, `public/fonts/`) are embedded. Charts come from ECharts as PNG. A typical report is ~180 kB. jsPDF's optional helpers (html2canvas, canvg…) are CommonJS, so they are listed in `allowedCommonJsDependencies`; we never call them.
- **Run history:** every server run is saved to `simulation_runs` (`GET /api/scenarios/:id/runs`), for the profile page (FR-02). *(Active)*

### 2026-12-18 — PostgreSQL 17 + Prisma 7, with an in-memory fallback (Phase 1, steps 1–2)
- `docker-compose.yml` runs PostgreSQL 17 locally; `apps/server/prisma/schema.prisma` has all 12 tables from the spec (§7), snake_case table names, JSONB for scenario configs, run results and game actions. First migration: `prisma/migrations/…_init`.
- **Prisma 7** (latest stable) with the new `prisma-client` generator and the `@prisma/adapter-pg` driver adapter: no native query engine, ESM output that fits our NestJS ESM build. The client is generated into `src/generated/` (git-ignored) before build/test/start.
- `ScenariosService` keeps its method contract (now async) and talks to a `ScenarioStore`: PostgreSQL when `DATABASE_URL` is set, in memory when it is not. Why: tests, CI and anyone without Docker can still run the API, and the same contract tests prove both stores behave the same. CI runs the database tests against a real PostgreSQL service.
- Not done yet: seeding `pathogens`/`regions` from the engine presets, saving runs to `simulation_runs`. Auth (Konstantin) builds on the `users` table. (Later done: pathogens and run history in December, regions on 2026-12-21.) *(Active)*

### 2026-12-17 — Code is written in Claude Code; planning stays in the Claude Project chat
Claude Code works directly in the repo, runs tests and builds, and fits the branch/PR workflow. The Project chat keeps the big picture (spec, professor, hosting, reviews). Important decisions from either place are recorded **here**. *(Active)*

### 2026-12-17 — No server-side rendering (SSR) for now
The app runs fully in the browser; nothing needs SSR yet. SSR stays a **future option**, e.g. for link previews when a scenario link is shared. *(Revisit in Phase 2–3 if link previews matter)*

### 2026-12-17 — Host the frontend on Netlify (`viralnet-mk`), without the Angular Runtime plugin *(replaced 2026-12-28: Render)*
- Live at https://viralnet-mk.netlify.app, built from `master` on every push.
- Settings: build `npm run build -w @viralnet/web`, publish `apps/web/dist/web/browser`, package directory `apps/web`.
- The Netlify **Angular Runtime** plugin was removed: in a monorepo it compares the publish folder relative to `apps/web` with Netlify's path relative to the repo root, so the build always fails. It only adds SSR, which we don't use. The app is still 100% Angular.
- `apps/web/public/_redirects` (`/* /index.html 200`) keeps deep links working.
- New Netlify projects are private by default → project visibility set to **Public**.
- The GitHub Pages workflow is kept for manual use only. *(Active)*

### 2026-12-17 — Default branch is `master`
The GitHub repo was created with `master`; CI and docs follow it. *(Active)*

### 2026-12-14 — Virus mutations in the Command Center (FR-09)
Added by Konstantin. A new variant becomes more likely the more people are infected (from day 20, at least 30 days apart, at most one of each kind). Each variant is either 30% more contagious, 60% more deadly, or halves how well the vaccine works. Testing & tracing halves the chance, so the measure matters more. The do-nothing baseline uses the same rules with its own random stream, so "lives saved" stays a fair comparison. Variants are named Alpha, Beta, Gamma. Checked 2026-12-17: about 1.7 variants per game without testing, about 1.1 with testing. At first the escape variant only slowed vaccination down and people already vaccinated kept full protection; fixed on 2026-12-23 (see above). *(Done)*

### 2026-12-10 — Demo v0.1 scope
Landing page, Simulation Lab and Command Center working; NestJS API skeleton (health, pathogens, in-memory scenarios); CI. Login, database and multiplayer are later phases. *(Done)*

### 2026-12-10 — npm workspaces monorepo (`apps/web`, `apps/server`, `packages/engine`)
Simplest setup that both team members can run with plain `npm install` on Windows; no Nx or pnpm to learn. *(Active)*

### 2026-12-10 — One shared TypeScript engine for browser and server
Ported from the earlier Python (FastAPI) SEIR engine. Same code runs the Lab (in a Web Worker), the Command Center and, later, server-side multiplayer, so the server can be the referee. Seeded randomness so the same seed gives the same epidemic. *(Active)*

### 2026-12-10 — NestJS instead of plain Express for the backend
Same structure as Angular (modules, services, dependency injection, decorators); runs on Express underneath, so the spec stays accurate; built-in WebSocket gateways for Phase 3. *(Active)*

### 2026-12-10 — deck.gl instead of Leaflet for the map
3D columns per city, animated travellers and pulsing overloaded hospitals; works without third-party map tiles (country outline from Natural Earth, public domain). *(Active)*

### 2026-12-10 — Apache ECharts (own `vn-chart` wrapper) instead of Recharts / ngx-echarts
Recharts is React-only; a small wrapper avoids version conflicts with Angular 22 and keeps the bundle small (only the chart parts we use). *(Active)*

### 2026-12-10 — Own i18n service + hand-written Macedonian number format (instead of Transloco)
Tiny signal-based service with `t` / `loc` / `num` pipes, switches MK/EN without reload. Macedonian numbers are formatted by hand because some browsers ship without Macedonian locale data. *(Active; switch to Transloco only if it clearly helps)*

### 2026-12-10 — Custom design system in `styles.css` (no Angular Material / Tailwind yet)
The demo needed a distinctive "mission control" look; tokens + shared classes were faster and fully under control. The spec listed Material + Tailwind — adopt them later only if they save work. *(Revisit)*

### 2026-12-10 — Command Center uses the 20 largest cities with approximate populations
Enough for a convincing, fast game. Phase 2 replaces them with official State Statistical Office data, possibly all 80 municipalities. *(Replaced on 2026-12-26: official census numbers, still 20 cities)*

### 2026-12-10 — Frontend in Angular
Course requirement for Internet Programming. *(Fixed)*

### 2026-12-10 — Professor approved ViralNet 2.0 as a team project (Ivo + Konstantin)
Approved after the specification was sent. Work is split by modules so each person owns frontend + backend of their part (see `CLAUDE.md` §8). *(Fixed)*

### 2026-11-12 — Specification sent to the professor
Full spec in `docs/specification.md` (Macedonian): 6 modules, 18 functional requirements, architecture, database model, work split, phases. *(Done)*

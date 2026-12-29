# ViralNet 2.0

**Симулирај ја следната пандемија. · Simulate the next pandemic.**

ViralNet е веб-платформа за симулација на ширење на епидемии, проект по предметот *Интернет програмирање* на Универзитет Американ Колеџ Скопје (2026/27). Корисникот може да експериментира со болести и мерки во **Лабораторијата**, или да го преземе Министерството за здравство и да ја води Македонија низ криза во **Командната сала** — 3D мапа со 20 градови поврзани со патувања.

ViralNet is an epidemic simulation platform built with **Angular 22**, a **NestJS** API and one **shared TypeScript SEIR engine** that runs both in the browser (Web Worker) and on the server.

![Command Center](docs/screenshots/command.png)

| Simulation Lab | Landing page | End report |
| --- | --- | --- |
| ![Lab](docs/screenshots/lab.png) | ![Landing](docs/screenshots/landing.png) | ![End screen](docs/screenshots/end-screen.png) |

**Virus vs Ministry**: two players in real time, seen from the Virus side

![Multiplayer](docs/screenshots/multiplayer.png)

**Audience mode**: the big screen while a whole room votes from their phones

![Audience mode](docs/screenshots/audience.png)

**Real data** (light theme): COVID-19 in Macedonia, 2020–2024

![Real data](docs/screenshots/data.png)

> **Live demo: https://viralnet-mk.onrender.com**

---

## What works

**Command Center** (`/command`) — the game
- The first game starts with a short **guide** in five steps; the clock waits while you read, and the "?" button opens it again
- 3D map of Macedonia (deck.gl / WebGL2) with 20 cities; column height = active infections, colour = % infected
- Travellers move between cities along the busiest routes (gravity model); red dots carry the virus
- 9 measures with a daily cost and an effect on public trust; low trust makes people follow rules less
- Budget, hospital capacity per city (overloaded hospitals pulse red and raise mortality), vaccine unlocks on day 60
- Virus mutations: the more people are infected, the likelier a new variant (faster, deadlier or vaccine-escaping); testing & tracing halves the chance
- Live news ticker, speed controls (Space = pause, 1/2/3 = speed), city details, most-affected ranking
- End screen with grade S–F and **lives saved compared with doing nothing**
- **Leaderboard** (`/leaderboard`): submit a finished game when logged in. The browser sends only the moves; the server replays the game with the same engine and saves its own score, so scores can't be faked
- **Watch a game** from the leaderboard or your profile, day by day on the map (`/command?replay=ID`). Other players' games of today's challenge open tomorrow
- **Continue your game** after a refresh: the browser remembers the last one
- **Daily challenge:** one game a day that is the same for everybody (same disease, city and outbreak), with its own list for today and yesterday

**Simulation Lab** (`/lab`)
- 6 diseases (COVID-19, flu, measles, SARS, Ebola, Alpha-X from our first-semester project) or custom R₀, incubation, infectious period, IFR
- Population, initially infected, and a share of people **already immune** at the start (earlier waves or vaccination)
- Measures on a timeline (masks, distancing, schools, lockdown, vaccination) + quick scenarios
- 5–200 stochastic runs in a **Web Worker**: median curves with a 10–90% uncertainty band, Rt chart
- Pin up to 3 scenarios and compare, share a scenario as a link, export CSV
- Save to the server (short link, PDF report); the server then runs the saved scenario with the same engine and the Lab shows that it got the same result

**Real data** (`/data`) — COVID-19 in Macedonia
- Weekly reported cases and deaths 2020–2024 from Our World in Data (WHO), stored in PostgreSQL (`covid_daily`)
- Pick a wave (or any weeks): the API fits the growth rate and turns it into β and R₀ for our engine
- Later waves: the share of people **already immune** (suggested from the cases reported before the wave) turns the measured Rₜ into R₀ = Rₜ / (1 − immune)
- Our simulation of that wave next to what really happened, with "what if" sliders (R₀, share of infections reported, already immune) and a button to open it in the Lab
- **Deaths:** the model's weekly deaths (with an IFR slider) against the reported deaths

**Virus vs Ministry** (`/multiplayer`) — two players in real time, or you against the computer (also without an account)
- One player is the Ministry (the 9 measures), the other is the Virus: it earns points from the people it infects and spends them on new outbreaks in a city it picks on the map or in a list, or on mutations it chooses
- The server runs the game with the same engine and checks every move, over Socket.IO, so nobody can cheat
- Rooms with a 5-letter invite code or link; anyone with the code can watch, even without an account; a list of every move; the winner and both scores at the end

**Audience mode** (`/audience`) — a whole room plays together
- The host opens a game on the projector; everyone scans the QR code (or types the 5 letters) and becomes the mayor of a city, with no account and no name
- Phones vote for the measures they support. Every 10 days the server counts: a measure is on for the whole country when more than half of the voters support it
- The big screen shows the map, the votes and the news live; each phone shows its own city, and at the end its place among the 20 cities
- A phone that locks its screen or reloads comes back as the same mayor with the same votes

**Accounts & profile** (`/profile`): register and log in, change your name or password, or delete the account (`/profile/settings`); the profile shows your saved scenarios with the server's runs of each one, your Command Center games with statistics (average and best score, the score of each game, the best one per disease), your multiplayer games (result, opponent, number of voters), and 10 achievements (first game, outbreak stopped, an S, 1,000 lives saved, every disease played…)

**Administration** (`/admin`, admins only): activity overview (users, scenarios, server runs, games alone and with others, achievements) with new users and games per day for the last 30 days, change user roles, and add, edit or delete diseases and regions (the engine's own are read-only)

**Everywhere:** Macedonian / English switch without reload, light / dark theme, responsive down to phones, keyboard friendly, reduced-motion support. Checked for **WCAG 2.2 AA** with axe-core on every push (both themes, computer and phone).

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Angular 22 (standalone components, signals, zoneless), TypeScript, RxJS, Reactive Forms |
| Visuals | deck.gl (3D map), Apache ECharts (charts), Canvas 2D (landing animation) |
| Engine | `@viralnet/engine` — stochastic SEIR-D + multi-city model + game rules, pure TypeScript |
| Backend | NestJS 12 (Express), REST API |
| Database | PostgreSQL 17 (Docker) + Prisma 7 |
| Tests | Vitest (engine, server, web), Supertest (API), Playwright (browser tests) + axe-core (accessibility) |
| CI/CD | GitHub Actions (all tests with coverage limits, browser tests in 4 browsers, lint, CodeQL, daily check of the live site), Render (auto-deploy from `master`) |
| Auth | JWT + bcrypt, roles (user/admin), rate-limited login |
| Real time | Socket.IO (Virus vs Ministry, audience mode): NestJS gateways + socket.io-client; `uqr` draws the QR code |

## Project structure

```text
viralnet/
├── apps/
│   ├── web/                    Angular app
│   │   ├── e2e/                Playwright browser tests (+ axe accessibility checks)
│   │   └── src/app/
│   │       ├── core/           i18n (MK/EN), theme colours + light/dark switch, title strategy
│   │       ├── shared/         chart, slider form control, directives, toasts
│   │       └── features/
│   │           ├── landing/    home page + live particle simulation
│   │           ├── lab/        Simulation Lab + Web Worker
│   │           ├── data/       Real data: COVID-19 in Macedonia vs the model
│   │           ├── command/    Command Center: 3D map, game service
│   │           ├── multiplayer/ Virus vs Ministry: lobby, live game, Socket.IO service
│   │           └── audience/   Audience mode: big screen, phone page, Socket.IO service
│   └── server/                 NestJS API (prisma/ = database schema + migrations, data/covid/ = OWID snapshot)
├── packages/
│   └── engine/                 shared SEIR engine (used by web AND server)
├── docs/                       specification, screenshots
└── .github/                    CI, Pages deploy, PR/issue templates
```

## Getting started

Requirements: **Node.js 22.22+ or 24.15+** (LTS) and npm 10+. Check with `node -v`.

```bash
npm install          # installs everything (npm workspaces)
npm run dev          # web app → http://localhost:4200
npm run dev:server   # API → http://localhost:3001/api/health
npm test             # all tests: engine, server, web
npm run build        # production builds
```

### Tests

| What | Where | Command |
| --- | --- | --- |
| Engine: examples and **property tests** (hundreds of random epidemics and games follow the same rules) | `packages/engine/src/*.spec.ts` | `npm run test:engine` |
| Server: units, the API over HTTP and Socket.IO, **security** (who may use each route, changed tokens, random input) | `apps/server/src/**/*.spec.ts`, `apps/server/test/` | `npm test`, `npm run test:e2e -w @viralnet/server` |
| Database: the same rules for the stores in memory and in PostgreSQL, and the whole API with PostgreSQL | `*.db-spec.ts` | `npm run test:db` |
| Web: components, services, guards, pipes and directives with `TestBed` | `apps/web/src/**/*.spec.ts` | `npm run test -w @viralnet/web` |
| Browser: whole games, accounts, admin, accessibility, themes, every page on five screen sizes, a server that is down | `apps/web/e2e/` | `npm run e2e` |
| Main pages in **Firefox, Safari's engine and iPhone size** | `apps/web/e2e/smoke.e2e.ts` | `npm run e2e:browsers` |
| The same main pages in the **finished production build**, the files Render publishes | `apps/web/playwright.build.config.ts` | `npm run e2e:build` |
| Every text exists in both languages; every **requirement** (FR, NFR) has a test | `scripts/` | `npm run check` |

`npm run test:cov` shows how much of the code the tests use and fails below the limit (it needs the database, see below). CI runs all of this for every pull request and shows the coverage and a table with the tests of every requirement on the summary page of the run, next to lint, type checks, CodeQL and a check of the packages. Every morning the smoke tests also open the live site.

### Browser tests (Playwright)

```powershell
cd apps/web; npx playwright install chromium; cd ../..   # once per computer: downloads Chromium for the tests
npm run e2e                                              # builds the API, starts API + web, runs every browser test
cd apps/web; npx playwright install firefox webkit; cd ../..   # once, for the other browsers
npm run e2e:browsers                                     # the main pages in Firefox, Safari's engine and iPhone size
```

Playwright starts the API (in memory, no database needed) on port 3001 and the web app on 4200 by itself, and stops them at the end. If `npm run dev` and `npm run dev:server` are already running, it uses those. The tests fail on any error in the browser console. In CI a failed run uploads a report with screenshots and a trace.

### Database (PostgreSQL)

The API works without a database (scenarios are then kept in memory). To save them for real you need **Docker Desktop**:

```powershell
npm run db:up                                              # start PostgreSQL (docker-compose.yml)
Copy-Item apps/server/.env.example apps/server/.env        # DATABASE_URL for the API
npm run db:migrate                                         # create the tables
npm run dev:server                                         # /api/health now says "storage": "postgres"
npm run test:db                                            # tests against the real database
```

ViralNet's PostgreSQL listens on **localhost:5433** (`DATABASE_URL=postgresql://viralnet:viralnet@localhost:5433/viralnet`), not the usual 5432, so it never clashes with another PostgreSQL already running on your computer.

The schema (12 tables from the specification, §7) is in `apps/server/prisma/schema.prisma`. `npm run db:studio -w @viralnet/server` opens a table viewer.

## API

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | Service status (`storage`: `postgres` or `memory`) |
| POST | `/api/auth/register` | `{ email, password, displayName }` → `{ token, user }` (rate limited) |
| POST | `/api/auth/login` | `{ email, password }` → `{ token, user }` (rate limited) |
| GET | `/api/auth/me` | The logged-in user (needs `Authorization: Bearer <token>`) |
| PATCH | `/api/auth/me` | Change your name: `{ displayName }` |
| POST | `/api/auth/password` | `{ current, password }` → `{ token, user }`; logs out all other devices (rate limited) |
| DELETE | `/api/auth/me` | Delete your account: `{ password }` (rate limited; the only admin can't) |
| GET | `/api/users` | All users, **admin only** |
| PATCH | `/api/users/:id/role` | `{ role: 'user' \| 'admin' }`, **admin only**; not your own role. Counts at once (the server checks the current role, not the one in the token) |
| GET | `/api/admin/activity` | Activity overview, **admin only**: users (and admins), saved scenarios, server runs, Command Center games, multiplayer games and achievements, each with how many were added this week; `days` has the new users and games of each of the last 30 days |
| GET / POST | `/api/admin/pathogens` | Diseases in the database, **admin only**; add one with `{ name, beta, incubationDays, infectiousDays, mortalityRate }` |
| PATCH / DELETE | `/api/admin/pathogens/:id` | Change or delete a disease an admin added, **admin only** (the engine presets can't be changed) |
| GET | `/api/pathogens` | Diseases the games offer: the presets from the shared engine, then the ones admins added |
| GET | `/api/pathogens/:id` | One disease |
| GET | `/api/scenarios` | All scenarios, **admin only** |
| GET | `/api/scenarios/mine` | The logged-in user's scenarios |
| POST | `/api/scenarios` | Save a scenario (validated): `{ name, pathogen?, config }`; with a token it belongs to you |
| GET | `/api/scenarios/:id` | One scenario (by id or share code) |
| GET | `/api/scenarios/:id/runs` | Earlier server runs of the scenario (`simulation_runs`) |
| POST | `/api/scenarios/:id/run?runs=50` | Run it on the server, saves and returns the summary |
| DELETE | `/api/scenarios/:id` | Delete (owned scenarios: only the owner or an admin) |
| GET | `/api/leaderboard?difficulty=normal&limit=20` | Command Center leaderboard: each player's best game, best first |
| GET | `/api/leaderboard/mine` | All of your own Command Center games, newest first (logged in) |
| POST | `/api/leaderboard` | `{ pathogenId, originCityId, difficulty, seed, moves }` (logged in): the server replays the game with the engine and saves its own score |
| GET | `/api/leaderboard/daily?date=2026-12-27` | The list of the daily challenge for that day (today by default) |
| GET | `/api/leaderboard/:id` | One game with its moves, to watch it. 403 for other players' games of today's challenge, 410 for a game played with older rules |
| GET | `/api/multiplayer/mine` | Your finished Virus vs Ministry games (also against the computer) and audience games, newest first (logged in) |
| GET | `/api/achievements/mine` | Your achievements (logged in): every one, whether you have it and since when, and which ones are new |
| GET | `/api/covid` | Countries with real data (now `MKD`) |
| GET | `/api/covid/MKD` | Weekly reported cases and deaths, with source and licence |
| GET | `/api/covid/MKD/estimate?from=2020-09-27&to=2020-11-08` | Growth rate, doubling time, Rₜ, β and R₀ for those weeks (optional `incubationDays`, `infectiousDays`, and `immune` = share already immune, 0–0.95) |
| POST | `/api/covid/MKD/import` | Import the bundled data file again, **admin only** |

### Multiplayer (Socket.IO, namespace `/versus`)

Virus vs Ministry runs on the server over Socket.IO. The browser connects to `/versus` with its JWT in the handshake (`auth: { token }`); playing with people needs a login, watching and playing against the computer do not. Every message gets an answer `{ ok: true, … }` or `{ ok: false, error }`, and everyone in a room gets the new `state` after every day and every move.

| Message | Body | What it does |
| --- | --- | --- |
| `create` | `{ setup: { pathogenId, originCityId, difficulty }, side, computer? }` | New room with a 5-letter code; you take `ministry` or `virus`. With `computer: true` the computer takes the other side and the game starts at once |
| `join` | `{ code, side? }` | Take the free seat (joining again after a disconnect gives you your seat back) |
| `watch` | `{ code }` | Watch as a spectator |
| `start` | – | The host starts the game once both seats are taken |
| `act` | `{ type: 'policy', policyId }` / `{ type: 'outbreak', cityId }` / `{ type: 'mutate', kind }` | A move; the server checks it with the engine |
| `leave` | – | Leave the room |

### Audience mode (Socket.IO, namespace `/audience`)

The host needs a login, phones don't. Answers and `state` work as above; `closed` tells everyone that the host closed the room.

| Message | Body | What it does |
| --- | --- | --- |
| `create` | `{ setup: { pathogenId, originCityId, difficulty } }` | New room with a 5-letter code |
| `host` | `{ code }` | Take the big screen back after a reload |
| `start` / `close` | – | The host starts the game / closes the room |
| `look` | `{ code }` | Is there such a room, and how many mayors does each city have |
| `join` | `{ code, cityId, mayorId? }` | Become a mayor; with the `mayorId` from before you get your seat and votes back |
| `vote` | `{ policies }` | The whole ballot: every measure you support (an empty list is a vote for none) |

## Angular concepts → where we used them

| Concept | Where |
| --- | --- |
| Standalone components, `OnPush`, zoneless | every component |
| Signals, `computed`, `effect`, `input()`, `output()` | `game.service.ts`, `lab.ts`, `map-view.ts`, `count-up.directive.ts`, `features/data/data.ts`, `core/color-scheme.ts` |
| `linkedSignal` (a signal that starts from another one and can then be changed) | `features/leaderboard/leaderboard.ts` (the open list starts from `?daily=`, then follows the tabs) |
| New control flow `@if` / `@for` / `@switch` / `@empty` | all templates |
| Router: lazy `loadComponent`, view transitions, component input binding (`?s=` / `?id=` / `?code=` / `?replay=` links, `/audience/:code`, route `data` → `mode` input) | `app.routes.ts`, `app.config.ts`, `lab.ts`, `auth-page.ts`, `multiplayer.ts`, `audience-phone.ts`, `command.ts` |
| WebSocket (Socket.IO) wrapped in a component-provided service with signals | `features/multiplayer/versus.service.ts` (state, side, news as signals), `features/audience/audience.service.ts`; both take their seat back after a lost connection; shared helpers in `core/api/game-socket.ts` |
| Small reusable component with required inputs | `shared/qr-code.ts` (`vn-qr`: a link as an SVG QR code) |
| Route guards (functional `CanActivateFn`) | `authGuard`, `adminGuard`, `guestGuard` in `core/auth/auth.guards.ts` |
| HTTP interceptor (functional) | `core/auth/auth.interceptor.ts` adds the JWT, logs out on 401 |
| `httpResource` (signal-based HTTP) | `features/profile/profile.ts`, `features/admin/admin.ts`, `features/leaderboard/leaderboard.ts` (the URL follows the difficulty tab, so the list reloads by itself); with query params that follow signals and `hasValue()` / `error()` states in `features/data/data.ts` |
| `@let` template variables | `features/data/data.html` |
| Theming with signals + CSS custom properties (`<html data-theme>`) | `core/color-scheme.ts` (light/dark, saved in localStorage), tokens in `styles.css` |
| Custom `TitleStrategy` (translated tab titles) | `core/i18n/title-strategy.ts` |
| Dependency injection: root services + component-scoped providers | `I18n`, `ToastService`, `Auth`, `GameService`, `SimulationService` |
| Reactive Forms: `FormGroup`, `FormArray`, cross-field validators | `features/lab/lab.ts`, `features/auth/auth-page.ts`, `features/profile/settings.ts` (`passwordsMatch` in `core/auth/password.ts`); our own validator `minTrimmedLength` in `shared/validators.ts` |
| Custom form control (`ControlValueAccessor`) | `shared/slider-field.ts` (also reads its value out to screen readers with `aria-valuetext`) |
| Custom pipes | `t`, `loc`, `num` in `core/i18n/pipes.ts` |
| Custom directives | `vnCountUp` (animated numbers), `vnReveal` (scroll reveal) |
| HttpClient | map geometry in `map-view.ts`; REST calls in `features/lab/scenario-api.ts` |
| `InjectionToken` + environment files (`fileReplacements`) | `core/api/api-url.ts`, `src/environments/` (API URL per build) |
| Component communication with `input()` / `output()` / `model()` | `vn-saved-scenarios` (presentational) ↔ `lab.ts` (does the HTTP calls); two-way `[(target)]` between the guide (`features/command/guide.ts`) and the Command Center, which marks the part the guide explains |
| `afterRenderEffect()` | `command.ts` scrolls to the part the guide explains, after the page has marked it |
| `viewChild()` signal queries | `lab.ts` reads the `vn-chart` components to put the charts in the PDF; `app.ts` focuses `<main>` for "Skip to content" |
| Lazy `import()` of a library | jsPDF is loaded only when you press PDF (`pdf-report.ts`); ECharts after the page's text is on screen (`shared/chart.ts` → `shared/echarts.ts`) |
| RxJS | `valueChanges` + `debounceTime`, router events → `toSignal`, `finalize` on HTTP saves, `forkJoin` + `toObservable` (the Lab's server check waits for the server run **and** the Web Worker, `lab.ts`) |
| Web Worker | `features/lab/simulation.worker.ts` |
| Unit tests | `*.spec.ts` (Vitest), `HttpTestingController` for HTTP, `TestBed.createComponent` for components, `TestBed.overrideComponent` to swap the chart and the map for stubs (`src/testing/stubs.ts`), `RouterTestingHarness` for the guards (`core/auth/auth.guards.spec.ts`), a fake Socket.IO connection (`src/testing/fake-socket.ts`) |
| Accessibility (keyboard, ARIA) | roving `tabindex` + arrow keys for the disease `radiogroup` (`lab.ts` `pathogenKey`), skip link, `role="img"` charts, `.sr-only` text; checked by axe in `e2e/a11y.e2e.ts` |
| Browser (end-to-end) tests | Playwright in `apps/web/e2e/` with our own fixture that fails a test on any console error (`fixtures.ts`) |

## Deploy

Everything is hosted on **Render** (free plan) from one settings file, [`render.yaml`](render.yaml). The website and the API are two services in it.

### Website (Render static site)

Every push to `master` that changes `apps/web`, `packages/engine` or the dependencies rebuilds and publishes https://viralnet-mk.onrender.com. The website is only static files, so it never sleeps (the API does, see below).

| Setting in `render.yaml` (service `viralnet-mk`) | Value |
| --- | --- |
| Build command | `npm ci --include=dev && npm run build -w @viralnet/web` |
| Publish directory | `apps/web/dist/web/browser` |
| Rewrite | `/*` → `/index.html`, so deep links such as `/lab` work after a refresh |
| Previews | every pull request that changes the website gets its own link |

The old site on Netlify, https://viralnet-mk.netlify.app, still exists but can be behind: Netlify's free plan stops publishing after about 20 updates a month (see `docs/decisions.md`, 2026-12-28). `apps/web/public/_redirects` is its rewrite rule. A manual GitHub Pages workflow also exists in `.github/workflows/deploy-pages.yml`.

### API hosting (Render + Neon, both free)

The API runs on **Render** (free web service, Frankfurt) and its database on **Neon** (free PostgreSQL, Frankfurt). Everything Render needs is in [`render.yaml`](render.yaml) (a Render Blueprint): build `npm ci --include=dev && npm run build:server`, start `npm run start:server` (applies new Prisma migrations, then starts the API), health check `/api/health`. It redeploys by itself when `apps/server`, `packages/engine` or the dependencies change on `master`.

One-time setup:

1. **Neon:** create a project (region *AWS Europe Central 1, Frankfurt*). In **Connect**, turn **Connection pooling off** and copy the connection string.
2. **Render:** **New → Blueprint**, pick this repository, branch `master`. Render asks for `DATABASE_URL` (paste the Neon string) and `ADMIN_EMAILS`; `JWT_SECRET` is generated.
3. When the first deploy is green, put the API address in `apps/web/src/environments/environment.ts` (`apiUrl`), so the website shows login and "Save to server". Ours: **https://viralnet-api.onrender.com/api** (`/api/health` shows the status).

| Render variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon connection string (direct, not pooled) |
| `JWT_SECRET` | generated by Render |
| `ADMIN_EMAILS` | comma-separated emails that become admins when they register |
| `CORS_ORIGINS` | `https://viralnet-mk.onrender.com,https://viralnet-mk-pr-*.onrender.com,https://viralnet-mk.netlify.app,https://*--viralnet-mk.netlify.app` (live site + PR previews, and the old Netlify site) |
| `CLIENT_IP_HEADER` | `cf-connecting-ip`: the login rate limit counts per visitor with Cloudflare's header, which can't be faked (`/api/health` shows `clientIpFrom: "header"`) |
| `NODE_ENV` | `production` |

On the free plan the API **sleeps after 15 minutes** without visitors; the next request wakes it in about a minute. Open `/api/health` a minute before a demo.

## Roadmap

| Phase | Content | Status |
| --- | --- | --- |
| 0 | Setup, specification, first demo | ✅ Done |
| 1 | Engine, auth (JWT), layout, PostgreSQL | ✅ Engine, database, auth, Lab ↔ API, API hosted on Render + Neon |
| 2 | MVP: Simulation Lab + Command Center | ✅ Lab, Command Center with mutations, leaderboard, light/dark theme |
| 3 | Multiplayer "Virus vs Ministry" + audience mode (QR) | ✅ Virus vs Ministry (`/multiplayer`), audience mode (`/audience`) |
| 4 | Real COVID-19 data for Macedonia + admin panel | ✅ Real data (`/data`), admin panel (`/admin`) |
| 5 | End-to-end tests, polish | 🔄 Browser tests, accessibility checks and loading speed ✅ |

Full specification (Macedonian): [docs/specification.md](docs/specification.md) · Decisions: [docs/decisions](docs/decisions) and the older ones in [docs/decisions.md](docs/decisions.md) · Guide for Claude Code: [CLAUDE.md](CLAUDE.md)

## Team

| | Owns |
| --- | --- |
| **Иво Сарџовски-Теовски** | Engine, Simulation Lab, real data, database, DevOps |
| **Константин Пандиловски** | Command Center, multiplayer, auth & profiles, admin |

How we work together: [CONTRIBUTING.md](CONTRIBUTING.md)

## Data & disclaimer

- Country borders and lakes: [Natural Earth](https://www.naturalearthdata.com/) (public domain), simplified.
- COVID-19 cases and deaths for Macedonia: [Our World in Data](https://github.com/owid/covid-19-data) (based on WHO figures), **CC BY 4.0**. Snapshot and notes in `apps/server/data/covid/`.
- City populations: total resident population from the 2021 census, [State Statistical Office](https://www.stat.gov.mk/xls/2022/2.1.22.10-mk-en.xlsx) (table T-01). Travel between cities is estimated from their size and distance.
- Disease parameters are rounded, illustrative values. **This is an educational simulation, not a forecast.**

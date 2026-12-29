# CLAUDE.md — ViralNet 2.0

Read this first in every session. It is the single source of truth for how this project works.
Important decisions and their reasons are in `docs/decisions/` (one file each, since 2026-12-28) and `docs/decisions.md` (the older ones); the approved specification is in `docs/specification.md` (Macedonian).

---

## 1. What this project is

**ViralNet 2.0** — a web platform for simulating epidemic spread, built as the team project for the course
**Internet Programming (Интернет програмирање)** at University American College Skopje (UACS), 2026/27.

- **Team:** Иво Сарџовски-Теовски (Ivo, GitHub `IvoT7`) and Константин Пандиловски (Konstantin, GitHub `QuiteNew`).
- **Professor:** asked for a solo project; approved this as a **team project** (Dec 2026) after receiving the specification,
  because it is big enough for two. Keep it that way: every module must clearly belong to one person (section 8).
- **Hard requirement from the course:** the frontend **must be Angular**. The course is frontend-focused, so frontend quality is graded most.
- **History:** the same epidemic idea has been extended every semester (C++ console → C++ OOP + SFML → Python + Plotly →
  data science on real COVID data → FastAPI + React SEIR engine → ViralNet game with Azure DevOps). This version is a full rewrite.

### The four modes
| Mode | Route | Status |
| --- | --- | --- |
| **Command Center** — 3D map game: you are the Ministry of Health for 180 days | `/command` | ✅ playable |
| **Simulation Lab** — build scenarios, measures on a timeline, 50 stochastic runs, compare, share | `/lab` | ✅ working |
| **Multiplayer "Virus vs Ministry"** (1v1 in real time or against the computer, spectators) | `/multiplayer` | ✅ working (Dec 2026) |
| **Audience mode** (whole classroom joins by QR) | `/audience` | ✅ working (Dec 2026) |
| **Real data** — COVID-19 in Macedonia vs our simulation | `/data` | ✅ working (Dec 2026) |

### Live links
- **Live demo:** https://viralnet-mk.onrender.com (Render static site `viralnet-mk`, Ivo's account, since 2026-12-28)
- **Old site:** https://viralnet-mk.netlify.app (Netlify project `viralnet-mk`, team "IvoT7's team"): can be behind, see "Hosting / deploy" in §5
- **Repo:** https://github.com/IvoT7/viralnet-2.0 — default branch **`master`**

---

## 2. Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | **Angular 22** (standalone components, signals, zoneless, OnPush), TypeScript, RxJS, Reactive Forms |
| Visuals | **deck.gl 9** (3D map, no basemap tiles), **Apache ECharts 6** (via our own `vn-chart` wrapper), Canvas 2D (landing animation) |
| Engine | `@viralnet/engine` — pure TypeScript: stochastic SEIR-D, ensemble runs, 20-city travel model, game rules |
| Backend | **NestJS 12** (ESM, runs on Express), REST under `/api` |
| Database | **PostgreSQL 17** (`docker-compose.yml`) + **Prisma 7** (`prisma-client` generator, `@prisma/adapter-pg`) |
| Tests | Vitest everywhere (engine, server, web), Supertest for the API, **Playwright** browser tests + **axe-core** accessibility checks (`apps/web/e2e/`) |
| Monorepo | **npm workspaces** (no Nx, no pnpm) |
| CI | GitHub Actions `.github/workflows/ci.yml` (Node 24) |
| Hosting | **Render** (`render.yaml`): the website as a free static site, the API as a free web service in Frankfurt. Database on **Neon** (free PostgreSQL, Frankfurt). |
| Auth | JWT (`@nestjs/jwt`, 7 days) + bcrypt (`bcryptjs`, 10 rounds), roles `user`/`admin`, `@nestjs/throttler` on login/register |
| Real time | **Socket.IO** (`@nestjs/websockets` + `@nestjs/platform-socket.io` on the server, `socket.io-client` in the browser), namespace `/versus` |

Node: **22.22+ or 24.15+** (Angular 22 requirement). `.nvmrc` says 24.

---

## 3. Repository map

```text
viralnet/
├── apps/web/                       Angular app (@viralnet/web)
│   ├── e2e/                        Playwright browser tests (*.e2e.ts): fixtures.ts (fails on any console error), home, lab,
│   │                               data, theme, phone (390 px), accounts, multiplayer + audience (whole games with several pages), daily (challenge from start to list), replay (watch a leaderboard game, continue after a refresh), diseases (admin adds one, the games offer it), a11y (axe WCAG 2.2 AA + keyboard), loading (pages don't jump),
│   │                               guide (the first game; other tests start with it already seen), statistics (profile + admin charts),
│   │                               admin (regions, roles), layout (every page on five screen sizes); serve-build.mjs serves the production build for playwright.build.config.ts
│   ├── playwright.config.ts        starts the API (in memory) on 3001 and ng serve on 4200, then runs Chromium (and smoke.e2e.ts in Firefox, WebKit and iPhone size)
│   ├── public/
│   │   ├── _redirects              SPA fallback for the old Netlify site: /*  /index.html  200   (on Render: `routes` in render.yaml)
│   │   ├── data/mk-region.geo.json Macedonia + neighbours + lakes (Natural Earth, public domain)
│   │   ├── fonts/                  Inter TTF (OFL) for the PDF report (Cyrillic)
│   │   └── favicon.svg
│   └── src/
│       ├── styles.css              design tokens + shared UI classes (buttons, panels, kpi, sliders, seg…)
│       └── app/
│           ├── app.ts/html/css     shell: top nav, footer (hidden on /command), toasts
│           ├── app.routes.ts       lazy loadComponent routes: '', 'lab', 'command', 'data', 'multiplayer', 'audience', 'audience/:code', 'leaderboard', 'login', 'register', 'profile' + 'profile/settings' (authGuard), 'admin' (adminGuard)
│           ├── app.config.ts       router (view transitions, input binding), HttpClient, TitleStrategy
│           ├── core/
│           │   ├── api/api-url.ts  API_URL InjectionToken (from src/environments/: Render URL in production, localhost:3001 in dev, '' = server features hidden)
│           │   ├── api/diseases.ts Diseases (component-provided): engine presets + the ones admins added, for the games
│           │   ├── auth/           Auth service (signals, JWT in localStorage), authInterceptor, authGuard/adminGuard/guestGuard
│           │   ├── i18n/           I18n service (signals), dictionary.ts (ALL text, mk+en), pipes t/loc/num, title strategy
│           │   ├── theme.ts        state colours (S/E/I/R/D/V), intervention colours, CHART_COLORS and MAP_COLORS per theme, helpers
│           │   └── color-scheme.ts ColorScheme service: light/dark theme (signals, localStorage, <html data-theme>)
│           ├── shared/             vn-chart (chart.ts; the ECharts library is in echarts.ts, loaded lazily), vn-slider (ControlValueAccessor), vnCountUp, vnReveal, toasts, logo
│           └── features/
│               ├── landing/        home page + hero-sim.ts (agent-based canvas animation)
│               ├── lab/            lab.ts (Reactive Forms), lab-charts.ts, simulation.service.ts, simulation.worker.ts,
│               │                   scenario-api.ts (HTTP, server run check), my-scenarios.ts (localStorage list), saved-scenarios.ts (panel),
│               │                   pdf-report.ts (jsPDF), share-link.ts (?s= encode/decode)
│               ├── data/           /data real COVID-19 data: data.ts/html/css, covid-model.ts (API types, comparison scenario),
│               │                   data-charts.ts (ECharts options), waves.ts (preset waves)
│               ├── command/        command.ts/html/css, game.service.ts (game clock + news + recorded moves; also watches a leaderboard game and continues a saved one), saved-game.ts (localStorage), map-view.ts (deck.gl),
│               │                   guide.ts (five cards in the first game, `viralnet.guide` in localStorage),
│               │                   leaderboard-api.ts (submit a game, list URL)
│               ├── leaderboard/    /leaderboard: best game per player, tabs per difficulty (httpResource)
│               ├── auth/           auth-page (login + register, one component, mode from route data)
│               ├── profile/        profile: saved scenarios + their server runs, your games (alone and multiplayer), achievements (httpResource);
│               │                   profile-stats.ts (averages, score of each game, best per disease);
│               │                   settings.ts = /profile/settings: name, password, delete the account;
│               │                   achievements-api.ts (also used by the end screen for "new achievement" toasts)
│               ├── multiplayer/    /multiplayer: Virus vs Ministry lobby, waiting room, live game (multiplayer.ts),
│               │                   versus.service.ts (component-provided: the Socket.IO connection as signals)
│               ├── audience/       /audience: big screen (audience-host.ts), /audience/:code: phones (audience-phone.ts, no map, no login),
│               │                   audience.service.ts (component-provided Socket.IO connection, takes the seat back after a reconnect)
│               └── admin/          /admin: activity tiles, activity-charts.ts (last 30 days), users + roles (admin.ts), vn-admin-pathogens and
│                                   vn-admin-regions (table + typed reactive form each, admin-section.css)
├── apps/server/                    NestJS API (@viralnet/server)
│   ├── prisma/schema.prisma         database model (12 tables from spec §7 + leaderboard_entries) + prisma/migrations/
│   ├── prisma.config.ts             Prisma CLI config (reads apps/server/.env)
│   ├── .env.example                 copy to .env: DATABASE_URL, PORT
│   └── src/  main.ts, http-setup.ts (/api prefix, CORS_ORIGINS, TRUST_PROXY), client-ip.ts (CLIENT_IP_HEADER), app.module.ts, health/, pathogens/,
│             database/ (DatabaseModule: one shared PrismaClient or null → in-memory stores),
│             auth/ (register/login/me, account settings, session.ts checks a token, JWT guards, RolesGuard + @Roles, @CurrentUser), users/ (UserStore, admin list),
│             scenarios/ (service + validation, ScenarioStore: Prisma or in-memory, owners),
│             leaderboard/ (FR-10: replays submitted games with the engine, LeaderboardStore: Prisma or in-memory),
│             achievements/ (FR-02: 10 rules from games, multiplayer games + saved scenarios, AchievementStore: Prisma or in-memory),
│             admin/ (M6: GET /admin/activity, PathogenStore + RegionStore CRUD under /admin/…, engine rows read-only),
│             multiplayer/ (M4: VersusGateway on Socket.IO /versus, RoomManager runs the games, GameRecordStore → game_* tables, GET /multiplayer/mine;
│                          computer.ts = the computer player (guests can play it too, their games are not saved);
│                          audience mode: AudienceGateway on /audience + AudienceManager; socket-common.ts is shared by both gateways),
│             covid/ (M5: CovidStore Prisma/in-memory, OWID CSV parser, weekly series, β estimate, import on start),
│             regions/ (fills regions + region_links from the engine on start), generated/ (git-ignored)
│   (data/covid/ next to src/: OWID snapshot for Macedonia, CC BY 4.0, + README on how to refresh it)
├── packages/engine/                @viralnet/engine (shared by web AND server)
│   └── src/  rng, types, pathogens, interventions, seir, ensemble, cities, world, game, versus, audience, daily, fit (β from real data), *.spec.ts
├── docker-compose.yml              local PostgreSQL 17 (container viralnet-db)
├── render.yaml                     Render Blueprint: hosts the API (free plan), database on Neon
├── docs/                           specification.md, decisions/ (new decisions, one file each), decisions.md (older ones), screenshots/
├── .github/                        ci.yml, security.yml (CodeQL, npm audit), live-check.yml (smoke tests on the live site, daily), dependabot.yml, deploy-pages.yml (manual only, Render is the host), PR + issue templates, CODEOWNERS
├── CONTRIBUTING.md                 git workflow for the team (Macedonian)
└── README.md                       overview + "Angular concepts → where we used them" table
```

---

## 4. Commands (run from the repo root)

```bash
npm install            # whole monorepo
npm run dev            # web → http://localhost:4200
npm run dev:server     # builds engine, then API → http://localhost:3001/api/health
npm test               # engine + server + web tests (must pass before every PR)
npm run build          # engine + web + server production builds
npm run test:engine    # engine only (fast)
npm run test:e2e -w @viralnet/server   # API tests
npm run e2e            # browser tests (Playwright): builds the API, starts API + web, runs Chromium
                       # once per computer first: cd apps/web; npx playwright install chromium
npm run db:up          # start PostgreSQL in Docker (docker-compose.yml), host port 5433
npm run db:migrate     # prisma migrate dev: apply/create migrations (needs apps/server/.env)
npm run e2e:browsers   # smoke.e2e.ts in Firefox, WebKit and iPhone size
npm run e2e:build      # smoke.e2e.ts on the finished production build (port 4300), like Render publishes it
npm run check          # every text is in both languages and used; every FR/NFR has a test (table)
npm run test:cov       # all unit, API and database tests with coverage; fails below the limits (needs the database)
npm run test:db        # Prisma store tests against the real database
npm run db:down        # stop PostgreSQL
npm run build:server   # engine + API production build (what Render runs)
npm run start:server   # prisma migrate deploy, then the built API (what Render runs)
```

The number of tests is not written here on purpose: that line caused a merge conflict in almost every PR. The commands above print it. Never remove a test to make a change pass; add tests with new logic. Coverage has lower limits (`vitest.config.ts` in the engine, `vitest.config.coverage.ts` in the server, `angular.json` in the web app): don't lower them, raise them when the coverage grows. A new API route must be added to the `ACCESS` list in `apps/server/test/security.e2e-spec.ts`, a new page to `apps/web/e2e/layout.e2e.ts` and `a11y.e2e.ts`, and a new limit in a form to `apps/server/src/limits.spec.ts`. Put the requirement in the name of a test group (`describe('Leaderboard (FR-10)'`): `scripts/requirements.mjs` reads it, and CI fails when a requirement has no test. CI also fails when `schema.prisma` was changed without a migration (`db:check`). The CI job must stay named **Build & test**: the branch protection waits for that name.

---

## 5. Rules you must follow

### Angular (this is what gets graded — show the concepts clearly)
- Standalone components only, `ChangeDetectionStrategy.OnPush`, `inject()`, signals (`signal`, `computed`, `effect`, `input()`, `output()`), new control flow (`@if`, `@for`, `@switch`). No NgModules.
- Selector prefix **`vn-`** (directives: `vn…` attribute, e.g. `vnCountUp`).
- New pages = lazy routes with `loadComponent` and a `title` that is a **dictionary key** (the TitleStrategy translates it).
- Feature-scoped state goes in a service provided in the component's `providers` (see `GameService`, `SimulationService`).
- Forms: Reactive Forms with typed `NonNullableFormBuilder`, custom validators for cross-field rules.
- **Gotcha:** `min`/`max` attributes on `<input type="number" formControlName>` become Angular validators and silently make the form invalid. Only add them if you really want validation.
- **Gotcha:** a full-height page needs its own `:host { display:block; height: calc(100vh - var(--topbar-h)) }` (see `command.css`).
- When you add an Angular concept the course covers (guard, interceptor, resolver, pipe, directive, signal store…), **add a row to the "Angular concepts → where we used them" table in README.md.**

### Text and languages (MK + EN)
- **Every user-visible string** goes in `apps/web/src/app/core/i18n/dictionary.ts` with **both `mk` and `en`**. Templates use `{{ 'key' | t }}`; never hard-code text. A test checks both languages exist.
- Default language is Macedonian. Numbers: `| num` pipe or `I18n.format()` (`'int' | 'compact' | 'pct' | 'dec1' | 'dec2'`). Macedonian formatting is hand-written (`formatMk`) because some browsers lack mk locale data — do not switch back to `Intl` for mk.
- Localized data objects use `{ mk, en }` + the `| loc` pipe.

### Engine (`packages/engine`)
- Pure TypeScript: **no Angular, no DOM, no Node-only APIs.** It must run in the browser, a Web Worker and NestJS.
- Randomness only through the seeded `Rng` (`createRng(seed)`), never `Math.random()` — same seed must give the same epidemic (needed for sharing and for server-run multiplayer).
- Relative imports end in **`.js`** (`import { x } from './seir.js'`) — required by the server's ESM build.
- Web uses the engine **source** via tsconfig `paths`; the server uses the **built** `dist` → run `npm run build:engine` before server work.
- Disease numbers are illustrative; label them as such in the UI.
- `SimConfig.initialImmune` puts people in R at the start (earlier waves, vaccination); the series include daily `newDeaths`. `estimateBeta(counts, disease, stepDays, immuneShare)` in `fit.ts` turns the growth rate into Rₜ, then R₀ = Rₜ/(1 − immuneShare) (at most `MAX_IMMUNE_SHARE` = 0.95).

### Server (`apps/server`)
- NestJS 12, ESM: relative imports end in `.js`. Global prefix `api`. Validate input in services and throw `BadRequestException` with a clear message.
- Storage: `ScenariosService` talks to a `ScenarioStore` (token `SCENARIO_STORE`). With `DATABASE_URL` set it is `PrismaScenarioStore` (PostgreSQL); without it, `InMemoryScenarioStore` (tests, CI unit/API tests, running without Docker). Both pass the same contract tests (`test/scenario-store.contract.ts`). New tables follow the same idea: a store interface + Prisma implementation.
- Prisma 7: the client is generated into `src/generated/prisma` (git-ignored) by `prisma generate`, which runs automatically before `build`, `test`, `test:e2e`, `test:db` and `start`. Import it from `../generated/prisma/client.js`. Change the schema → `npm run db:migrate -w @viralnet/server -- --name what_changed` and commit the new folder in `prisma/migrations/`.
- **API port is 3001** (not 3000, which is taken on Ivo's laptop): `PORT=3001` in `apps/server/.env`, default in `main.ts`, and `apiUrl` in `environment.development.ts`.
- The server's settings file is **`apps/server/.env`** (copy of `apps/server/.env.example`), not a `.env` in the repo root.
- **Local database port is 5433** (`docker-compose.yml` maps `5433:5432`). Ivo runs another PostgreSQL on **5432** on his laptop that must **never be touched**: never point anything local at port 5432. Only CI uses 5432 (its own service container).
- Auth: `JwtAuthGuard` (must be logged in), `OptionalJwtGuard` (guests allowed, `user` set if a token is sent), `RolesGuard` + `@Roles('admin')` (checks the role the account has **now** in the users table, not the one in the token, so a role change counts at once), `@CurrentUser()`. Env: `JWT_SECRET` (required in production), `ADMIN_EMAILS` (comma-separated, those emails become admins on register). Logout is client-side. Every request with a token looks the account up (`accountOf` in `session.ts`): a token stops working when the account is deleted or its password changes (`users.token_version`, `v` in the JWT). Answer a wrong password with 403, not 401, on routes that need a login: the website logs out on a 401. Scenarios with an owner can be deleted only by the owner or an admin; guest scenarios by anyone with the link. `GET /api/scenarios` (all) is admin-only.
- `.env` is loaded with Node's built-in `process.loadEnvFile()` (no dotenv). Tables are snake_case (`@@map`), fields camelCase.
- On start the API fills reference data: `pathogens` from the engine presets, `regions` + `region_links` from the engine cities (`regions/`), and `covid_daily` from `apps/server/data/covid/` when the table has no rows for the country (`covid/`). No manual seeding is needed on Render/Neon.
- In Claude's cloud sandbox `prisma migrate dev` refuses to run (non-interactive). Create a migration with `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` into a new `prisma/migrations/<timestamp>_<name>/migration.sql`, then `prisma migrate deploy`.
- Global HTTP setup lives in `http-setup.ts` (`configureHttp`): `/api` prefix, CORS (localhost always + `CORS_ORIGINS`, comma-separated, `*` = one host-name part (or a piece of it) for preview sites) and `TRUST_PROXY` (proxy hops for `req.ip`, for hosts that need it). The login/register rate limit counts per visitor with `clientIp()` (`client-ip.ts`): the header named in `CLIENT_IP_HEADER` (on Render `cf-connecting-ip`, set by Cloudflare, can't be faked), otherwise `req.ip`. **Never rate-limit on `X-Forwarded-For` on Render:** Render and Cloudflare keep whatever the visitor puts there. Verified live (2026-12-21): the 11th wrong login gets 429 even with a faked `X-Forwarded-For`, and a faked `CF-Connecting-IP` gets 403 from Cloudflare. `/api/health` shows `clientIpFrom: "header"` when it works. To test the limit from Claude's cloud sandbox, send all requests over **one** connection (`curl … --next …`): the sandbox gets a new outgoing IP for every new connection.

### Design
- Dark "mission control" look. Use the tokens in `styles.css` (`--panel`, `--border`, `--accent`, `--brand`…) and the state colours from `core/theme.ts` (S blue, E amber, I red, R green, D grey, V purple). Reuse shared classes (`.btn`, `.panel`, `.kpi`, `.seg`, `.badge`) before writing new CSS.
- Component CSS budget: warning 12 kB, error 24 kB.
- **Loading speed** (Dec 2026): pages must not jump while they load (`e2e/loading.e2e.ts`, layout shift below 0.1). The footer waits for the first page (`showFooter` in `app.ts`), and a page that waits for data keeps the room free (`.loading` on `/data`). Import ECharts only through `shared/echarts.ts` (lazy `import()` in `vn-chart`), never directly, or it ends up in the page's first download again.
- Must work at **390 px wide** (phones), with keyboard, and with `prefers-reduced-motion`.
- **Accessibility (WCAG 2.2 AA)** is checked by `apps/web/e2e/a11y.e2e.ts`: axe-core on home, Lab, /data, login, register, leaderboard, profile, account settings, admin, multiplayer lobby, audience mode (form; the big screen and phones in `audience.e2e.ts`, a running Virus vs Ministry game in `multiplayer.e2e.ts`) and the Command Center (start screen, in game, end report), in both themes, at 1280 and 390 px, plus keyboard tests. The logged-in pages use accounts that `e2e/global-setup.ts` makes once before the tests (register is rate limited; `ADMIN_EMAILS` for the test API is in `playwright.config.ts`). Keep it at zero problems; add a new page to its `PAGES` list. Rules that came out of the pass (Dec 2026): every control has a name that contains its visible text (axe `label-content-name-mismatch`), so prefer visible text + `.sr-only` over an `aria-label` that repeats it; hide things on phones with the `.sr-only` rules, not `display:none`, when they are a link's only name (the logo); a group of choices with `role="radio"` gets a roving `tabindex` and arrow keys (Lab disease picker); sliders (`vn-slider`) set `aria-valuetext` to the shown value; charts (`vn-chart`) have `role="img"` + a label and no animation with reduced motion; text on a part that stays dark needs `.theme-dark` so its colours pass contrast in the light theme.
- **"Skip to content"** calls `skipToContent()` in `app.ts` (focuses `<main tabindex="-1">`). Never use a plain `href="#id"` link for in-page jumps: `<base href="/">` turns it into `/#id`, which opens the home page.
- **Light and dark theme** (`core/color-scheme.ts`, Dec 2026). Dark is the default. Never hard-code dark-only colours (`#0a0f17`, `rgba(255,255,255,…)` hovers…) in page CSS: use the tokens (`--hover`, `--subtle`, `--input-bg`, `--track`, `--shadow`, `--bad-text`…), which `:root[data-theme='light']` in `styles.css` swaps. Charts get axis/grid/tooltip colours from `ChartText.colors` (`ColorScheme.chartColors()`), so their `computed` options rebuild when the theme changes. A part that must stay dark gets the class `.theme-dark` (landing hero). The Command Center follows the theme too (2026-12-23): its deck.gl map can't use CSS tokens, so its colours are in `MAP_COLORS` (`core/theme.ts`, one set per theme), read on every frame.

### Hosting / deploy
- **Website on Render** (free static site, `render.yaml`, service `viralnet-mk`, since 2026-12-28): deploys `master` when `apps/web`, `packages/engine` or the dependencies change. Build `npm ci --include=dev && npm run build -w @viralnet/web`, publishes `apps/web/dist/web/browser`. The `/*` → `/index.html` rewrite in `routes` keeps deep links (`/lab`, `/command`) working after refresh. It never sleeps. PRs that change the website get a preview link (`viralnet-mk-pr-<number>.onrender.com`).
- Render's free workspace has **500 build minutes and 5 GB of traffic a month**, shared by the website and the API. If they run out, builds (or the free services) stop until the next month.
- **Old site on Netlify** (`viralnet-mk.netlify.app`): its free plan has 300 credits a month and one live update costs 15, so it stops publishing after about 20 updates. That happened on 2026-12-27 (stuck on PR 20). Don't rely on it for the newest version. Its settings: build `npm run build -w @viralnet/web`, publish `apps/web/dist/web/browser`, package directory `apps/web`, visibility **Public**, no "Angular Runtime" plugin (it has a monorepo bug and only adds SSR), deep links from `apps/web/public/_redirects`.
- No server-side rendering for now. It is a **future option** (e.g. for link previews), not needed now.
- **API on Render** (free, `render.yaml` Blueprint, service `viralnet-api`, region Frankfurt, deploys `master` when `apps/server`, `packages/engine` or dependencies change). Build `npm ci --include=dev && npm run build:server`, start `npm run start:server` (runs `prisma migrate deploy` first, because Render's pre-deploy command is paid-only). Free instances **sleep after 15 min**; the first request takes ~1 min, so open `/api/health` before a demo.
- **Database on Neon** (free, Frankfurt), not Render Postgres (free Render databases are deleted after 30 days). Use the **direct** connection string (pooling off) as `DATABASE_URL`: Prisma migrations need a direct connection.
- Render variables: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET` (generated by Render), `ADMIN_EMAILS`, `CORS_ORIGINS`, `CLIENT_IP_HEADER=cf-connecting-ip`. The website needs none: the API address is `apiUrl` in `apps/web/src/environments/environment.ts`.

---

## 6. Git workflow (details in CONTRIBUTING.md)
- Never commit straight to **`master`**. Branch per task: `feat/…`, `fix/…`, `docs/…`, `refactor/…`.
- Conventional Commits in English: `feat(lab): export results as PDF`, `fix(command): …`.
- PR → CI green → **the other team member reviews and approves** → Squash and merge. Ivo uses **GitHub Desktop**.
- **Docs without merge conflicts** (2026-12-28): a decision is a new file `docs/decisions/YYYY-MM-DD-short-name.md`; never add one to `docs/decisions.md`. Change `README.md` and this file only when no other PR is open. Otherwise write what has to change under "Docs to update" in your decision file, and the next docs change takes it over and removes that section.
- Every PR mentions the requirement it implements (`FR-07`) and closes its issue.
- When you (Claude) finish a task: run `npm test` and `npm run build`, then summarise what changed and give a ready commit message.

---

## 7. Requirements (from the approved spec)

| ID | Module | Requirement | Status |
| --- | --- | --- | --- |
| FR-01 | M1 Auth | Register/login with email + password (JWT), logout | ✅ built by Claude at Ivo's request (2026-12-18); owner Konstantin reviews and takes over; account settings: change name and password, delete the account (Konstantin, 2026-12-27) |
| FR-02 | M1 Auth | Profile: simulation history, saved scenarios, achievements | ✅ saved scenarios with their server runs, your games, 10 achievements (Konstantin, 2026-12-23), multiplayer games (2026-12-27), statistics of your games (2026-12-28) |
| FR-03 | M2 Lab | Scenario: pathogen (β/R₀, incubation, infectious period, IFR), population, initial infected | ✅ + share already immune at the start (`initialImmune`, Dec 2026) |
| FR-04 | M2 Lab | Measures on a timeline (masks, distancing, schools, lockdown, vaccination) | ✅ |
| FR-05 | M2 Lab | Many runs + uncertainty band | ✅ (5–200 runs, Web Worker) |
| FR-06 | M2 Lab | Compare up to 3 scenarios | ✅ |
| FR-07 | M2 Lab | Save, share by link, export CSV and PDF | ✅ share link, CSV, PDF, save to server + short link `/lab?id=CODE` (Dec 2026) |
| FR-08 | M3 Command | Map by municipality with real population and links | ✅ 20 cities with official 2021 census populations, 76% of the country (Konstantin, 2026-12-26); travel links are estimated from size and distance; the other municipalities are not on the map |
| FR-09 | M3 Command | Budget, measures, virus mutations, hospital capacity per city | ✅ mutations added by Konstantin (2026-12-14); the escape variant really takes vaccine protection away (2026-12-23) |
| FR-10 | M3 Command | End of game with result and leaderboard | ✅ leaderboard added by Konstantin (2026-12-23): the server replays every submitted game; any game on the list can be watched, `/command?replay=ID` (2026-12-28) |
| FR-11 | M4 Multi | Lobby and rooms with invite code | ✅ 5-letter code + invite link `/multiplayer?code=` (Konstantin, 2026-12-23) |
| FR-12 | M4 Multi | 1v1 real time, server runs the simulation | ✅ Virus vs Ministry over Socket.IO; the server runs the engine and checks every move (Konstantin, 2026-12-23); you can also play against the computer, without an account too (2026-12-28) |
| FR-13 | M4 Multi | Spectators and move history | ✅ watch with the code (guests too), move history, saved in `game_events` (Konstantin, 2026-12-23) |
| FR-14 | M5 Data | Import COVID-19 data for Macedonia (Our World in Data) | ✅ OWID snapshot imported into `covid_daily` on start (Dec 2026) |
| FR-15 | M5 Data | Estimate β from real data; simulation vs reality chart | ✅ `/data`: β/R₀ from a wave's growth (API + engine `fit.ts`), simulation vs reality, "already immune" share for later waves (R₀ = Rₜ/(1−immune)), deaths vs the model's deaths (Dec 2026) |
| FR-16 | M6 Admin | CRUD pathogens and regions | ✅ add/edit/delete your own; engine presets and cities are read-only (Konstantin, 2026-12-23); the games offer the added diseases, but not for the leaderboard (2026-12-27) |
| FR-17 | M6 Admin | Manage users and roles | ✅ list users, change roles (not your own); the change counts at once (Konstantin, 2026-12-23) |
| FR-18 | M6 Admin | Activity overview | ✅ users, scenarios, server runs, games, multiplayer games, achievements, each with this week (Konstantin, 2026-12-23); new users and games per day (2026-12-28) |

Non-functional: simulation in a Web Worker (✅), responsive (✅), MK/EN (✅) + light/dark theme (✅ Dec 2026), keyboard & WCAG AA (✅ on home, Lab, /data, login, register, leaderboard, profile, admin, multiplayer lobby and waiting room, Command Center, multiplayer and audience mode in game too: axe + keyboard tests in CI, Dec 2026), bcrypt + JWT + validation + rate limiting (✅ on auth), TypeScript + Vitest + Playwright + CI (✅ Dec 2026), deployed online (✅ web + API on Render).

---

## 8. Who owns what

| Part | Owner |
| --- | --- |
| `packages/engine`, `features/lab`, M5 real data, `apps/server` base, database, CI/deploy | **Ivo** |
| `features/command`, M4 multiplayer + audience mode, M1 auth & profiles, M6 admin | **Konstantin** (first version of M1 auth was written by Claude at Ivo's request on 2026-12-18 so the team could move on; Konstantin reviews it, explains it, and builds on it) |
| design system (`styles.css`), `features/landing`, tests, presentation | together |

Each person builds **both frontend and backend** of their modules, so each can be graded on frontend work.

**From 2026-12-21 (new deal):** once API hosting is finished, each person builds **only their own modules**. When Ivo asks Claude for work, build only Ivo's parts; Konstantin builds his own (Command incl. leaderboard and vaccine escape, multiplayer, auth/profiles, admin). Every PR needs the other person's approval (`master` is protected, admins included, and nobody can approve their own PR).

---

## 9. Roadmap — what to build next

**Now, for version 1.0 (goal: Wednesday 2026-12-23, in the evening).** Ivo's modules are finished. What is still missing is Konstantin's, and he builds it (decided 2026-12-22, see `docs/decisions.md`). What is not ready by then stays out of version 1.0. Suggested order, small and visible things first (Konstantin decides):
1. ✅ Leaderboard (FR-10), done 2026-12-23.
2. ✅ Light Command Center (NFR-03), done 2026-12-23.
3. ✅ Profile (FR-02), done 2026-12-23: game history, server runs per scenario, achievements.
4. ✅ Admin (FR-16–18), done 2026-12-23: roles, diseases and regions, activity overview.
5. ✅ Real vaccine escape (FR-09 follow-up), done 2026-12-23.
6. ✅ Multiplayer (FR-11–13), done 2026-12-23. ✅ Audience mode (Phase 3), done 2026-12-27.

**Phase 0 — setup, spec, demo** ✅ done (Dec 2026)

**Phase 1 — core (next)**
1. ✅ `docker-compose.yml` with PostgreSQL; Prisma in `apps/server`; schema from `docs/specification.md` §7 (all 12 tables) — Dec 2026.
2. ✅ `ScenariosService` on Prisma through `ScenarioStore` (same method contract, now async) — Dec 2026. `pathogens` and `regions` are filled from the engine on start; runs are saved to `simulation_runs` (the Lab runs every saved scenario on the server too and shows that the result is the same).
3. ✅ Auth (Dec 2026, built by Claude at Ivo's request; Konstantin owns it and reviews it): register/login/logout, bcrypt, JWT, roles, rate limit; Angular: `/login`, `/register`, `authGuard`, `adminGuard`, `authInterceptor`, `/profile`, `/admin` (users list). Konstantin added run history, game history and achievements to the profile and role changes to admin (2026-12-23).
4. ✅ Lab ↔ API (Dec 2026): "Save to server" with a short link `/lab?id=CODE`, "My scenarios" (from this browser, localStorage), PDF report. Shown only when `environment.apiUrl` is set (dev), hidden on Netlify until step 5. After auth: scenarios belong to the logged-in user.
5. ✅ Host the API (Dec 2026, Ivo chose Render + Neon, both free): `render.yaml`, CORS/proxy settings, `start:server`. Live at https://viralnet-api.onrender.com/api (health: `/api/health`). `environment.ts` points the Netlify site at it, and `main.ts` pings `/health` on page load so the sleeping free instance starts waking early.

**Phase 2 — MVP complete**
- ✅ Lab: PDF export (FR-07), done Dec 2026.
- ✅ **Command: leaderboard saved on the server (FR-10)**, built by Konstantin on 2026-12-23. The browser sends only the setup, the seed and the moves; the server replays the game with `replayGame` (engine) and saves its own score in `leaderboard_entries`. `POST /api/leaderboard` (logged in, rate limited), `GET /api/leaderboard?difficulty=&limit=` (each player's best game). End screen: "Submit to leaderboard" with your rank; page `/leaderboard` with tabs per difficulty and your own row highlighted. Why a separate table and more: `docs/decisions.md`, 2026-12-23. ✅ **Daily challenge** (Konstantin, 2026-12-27): the same game for everybody, worked out from the date by the engine's `daily.ts`; `GET /api/leaderboard/daily?date=`, `/leaderboard?daily=`. If you change `daily.ts`, the pathogens or the cities, the challenges of all days change.
- ✅ **Command: real vaccine escape (FR-09 follow-up)**, built by Konstantin on 2026-12-23. `StepModifiers.vaccineEfficacy`: vaccination reaches the same share of people, but only that share of them become immune (`world.ts`). When the escape variant appears, about half of the vaccinated (`V`) move from R back to S, and the news says how many (`maybeMutate`, event `count`). Epidemics without an escape variant are exactly the same as before (no extra random draws). See `docs/decisions.md`, 2026-12-23.
- ✅ Official 2021 census populations for the 20 cities (FR-08), Konstantin, 2026-12-26. Possible next step: the other municipalities.
- ✅ Light/dark theme toggle (NFR-03), Dec 2026, on every page including the Command Center (2026-12-23).
- ✅ **Command: light theme (NFR-03)**, built by Konstantin on 2026-12-23. `command.css` uses the theme tokens, the map takes its colours from `MAP_COLORS`, the charts and grade colours follow the theme, and `ColorScheme.forceDark` is gone (the sun/moon button shows on `/command` too). See `docs/decisions.md`, 2026-12-23.

**Phase 3 — multiplayer (the "wow" for the presentation)**
- ✅ Virus vs Ministry (FR-11–13), Konstantin, 2026-12-23: Socket.IO namespace `/versus` (`apps/server/src/multiplayer/`), the server runs the game with the engine's `versus.ts` rules (Virus points, outbreaks, chosen mutations), lobby with 5-letter codes, spectators, move history, games saved in `game_sessions` / `game_players` / `game_events`. Rooms live in the server's memory (one instance on Render; a restart ends running games). `VERSUS_DAY_MS` sets the day length (700 ms, tests use a few ms). Render's free instance sleeps: the first connection after a while can take a minute, and socket.io-client keeps retrying by itself.
- ✅ **Audience mode**, Konstantin, 2026-12-27: Socket.IO namespace `/audience`. The host (logged in) shows a QR code on `/audience`; phones open `/audience/CODE`, pick a city and vote (no account, no names). Rules in the engine's `audience.ts`: votes are counted at the start and every 10 days, a measure is on when more than half of the voters support it. `AUDIENCE_DAY_MS` sets the day length (1000 ms, about 3 minutes a game). Tested with 30 simulated phones; still to do before a real demo: try it with real phones on the room's Wi-Fi, and open the site a minute early so the free API is awake. See `docs/decisions.md`, 2026-12-27.

**Phase 4 — real data + admin**
- ✅ Import OWID COVID-19 data for Macedonia into `covid_daily`; estimate β; chart simulation vs reality (FR-14–15), Dec 2026. The β method is the growth-rate fit described in `docs/decisions.md` (2026-12-21); if the earlier data-science notebook used another method, compare them before the presentation. ✅ Also done (Dec 2026): deaths vs the model's deaths (IFR slider) and an "already immune" share for later waves (suggested from the cases reported before the wave). Possible next step: more countries.
- ✅ Admin panel: pathogens, regions, users, activity (FR-16–18), Konstantin, 2026-12-23. ✅ The Command Center, multiplayer and audience mode offer the diseases admins added (2026-12-27, `core/api/diseases.ts`). Possible next step: the same in the Lab (Ivo).

**Phase 5 — finish**
- ✅ Playwright browser tests in CI (Dec 2026). ✅ Accessibility pass on Ivo's and shared pages (Dec 2026), and on Konstantin's pages, with the Command Center in game and its end report (2026-12-26).
- ✅ Performance pass (Dec 2026): no layout shift, ECharts loaded after the text, `robots.txt`. ✅ README and screenshots of Ivo's and shared pages; `command.png` and `end-screen.png` were retaken on 2026-12-26 and `multiplayer.png` was added (Konstantin).
- ✅ The footer says "Version 1.0" (`footer.version` in `dictionary.ts`, 2026-12-26). Release `v1.0.0` is on GitHub (2026-12-27).
- ✅ Version 1.1 (2026-12-27): audience mode, the daily challenge, multiplayer games on the profile. Release `v1.1.0` is on GitHub.
- ✅ Version 1.2 (2026-12-28): playing against the computer, watching leaderboard games, the guide, account settings, admin charts, profile statistics, the website on Render. Last step after the merge: create the GitHub Release `v1.2.0` (a label only; it deploys nothing). For a new version change `footer.version` in `dictionary.ts` and `version` in the root `package.json` (then run `npm install`, so the lockfile follows).
- No presentation is planned (§10). If the professor asks for one: start with the real COVID curve for Macedonia → live demo → audience mode with the whole room → architecture → who built what. Keep a backup video.

---

## 10. Known gaps and open questions
- **Dates (Ivo, 2026-12-22):** the course has given no deadline and there is no presentation. Ivo's own goal is to have the project finished by **Wednesday 2026-12-23, in the evening**. The approved specification (§10) still mentions a live demo and a presentation at the end.
- City populations are the official 2021 census numbers; travel between cities is a gravity model, not measured data; disease parameters are illustrative.
- The spec planned Angular Material + Tailwind, NgRx SignalStore and Transloco; the demo uses custom CSS, signal services and its own i18n. Adopt those only if they clearly help (see `docs/decisions.md`).

---

## 11. Working with Ivo
- Explain in simple, clear English; he also reads Macedonian. UI text is Macedonian-first.
- He is on **Windows** and commits with **GitHub Desktop**; give PowerShell commands when commands are needed.
- Prefer finishing work end to end (code + tests + build passing) over partial snippets, and say plainly what you could not do.

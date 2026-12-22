# CLAUDE.md — ViralNet 2.0

Read this first in every session. It is the single source of truth for how this project works.
Important decisions and their reasons are in `docs/decisions.md`; the approved specification is in `docs/specification.md` (Macedonian).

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
| **Multiplayer "Virus vs Ministry"** + **Audience mode** (whole classroom joins by QR) | — | ⏭ Phase 3 |
| **Real data** — COVID-19 in Macedonia vs our simulation | `/data` | ✅ working (Dec 2026) |

### Live links
- **Live demo:** https://viralnet-mk.netlify.app (Netlify project `viralnet-mk`, team "IvoT7's team")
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
| Hosting | **Netlify** (frontend). API on **Render** (free web service, `render.yaml`) + database on **Neon** (free PostgreSQL), both in Frankfurt. |
| Auth | JWT (`@nestjs/jwt`, 7 days) + bcrypt (`bcryptjs`, 10 rounds), roles `user`/`admin`, `@nestjs/throttler` on login/register |
| Planned | Socket.IO (Phase 3) |

Node: **22.22+ or 24.15+** (Angular 22 requirement). `.nvmrc` says 24.

---

## 3. Repository map

```text
viralnet/
├── apps/web/                       Angular app (@viralnet/web)
│   ├── e2e/                        Playwright browser tests (*.e2e.ts): fixtures.ts (fails on any console error), home, lab,
│   │                               data, theme, phone (390 px), accounts, a11y (axe WCAG 2.2 AA + keyboard), loading (pages don't jump)
│   ├── playwright.config.ts        starts the API (in memory) on 3001 and ng serve on 4200, then runs Chromium
│   ├── public/
│   │   ├── _redirects              Netlify SPA fallback: /*  /index.html  200   (do not delete)
│   │   ├── data/mk-region.geo.json Macedonia + neighbours + lakes (Natural Earth, public domain)
│   │   ├── fonts/                  Inter TTF (OFL) for the PDF report (Cyrillic)
│   │   └── favicon.svg
│   └── src/
│       ├── styles.css              design tokens + shared UI classes (buttons, panels, kpi, sliders, seg…)
│       └── app/
│           ├── app.ts/html/css     shell: top nav, footer (hidden on /command), toasts
│           ├── app.routes.ts       lazy loadComponent routes: '', 'lab', 'command', 'data', 'login', 'register', 'profile' (authGuard), 'admin' (adminGuard)
│           ├── app.config.ts       router (view transitions, input binding), HttpClient, TitleStrategy
│           ├── core/
│           │   ├── api/api-url.ts  API_URL InjectionToken (from src/environments/: Render URL in production, localhost:3001 in dev, '' = server features hidden)
│           │   ├── auth/           Auth service (signals, JWT in localStorage), authInterceptor, authGuard/adminGuard/guestGuard
│           │   ├── i18n/           I18n service (signals), dictionary.ts (ALL text, mk+en), pipes t/loc/num, title strategy
│           │   ├── theme.ts        state colours (S/E/I/R/D/V), intervention colours, CHART_COLORS per theme, helpers
│           │   └── color-scheme.ts ColorScheme service: light/dark theme (signals, localStorage, <html data-theme>, forceDark)
│           ├── shared/             vn-chart (chart.ts; the ECharts library is in echarts.ts, loaded lazily), vn-slider (ControlValueAccessor), vnCountUp, vnReveal, toasts, logo
│           └── features/
│               ├── landing/        home page + hero-sim.ts (agent-based canvas animation)
│               ├── lab/            lab.ts (Reactive Forms), lab-charts.ts, simulation.service.ts, simulation.worker.ts,
│               │                   scenario-api.ts (HTTP, server run check), my-scenarios.ts (localStorage list), saved-scenarios.ts (panel),
│               │                   pdf-report.ts (jsPDF), share-link.ts (?s= encode/decode)
│               ├── data/           /data real COVID-19 data: data.ts/html/css, covid-model.ts (API types, comparison scenario),
│               │                   data-charts.ts (ECharts options), waves.ts (preset waves)
│               ├── command/        command.ts/html/css, game.service.ts (game clock + news), map-view.ts (deck.gl)
│               ├── auth/           auth-page (login + register, one component, mode from route data)
│               ├── profile/        profile (user + saved scenarios via httpResource)
│               └── admin/          admin (users list, admins only)
├── apps/server/                    NestJS API (@viralnet/server)
│   ├── prisma/schema.prisma         database model (12 tables, spec §7) + prisma/migrations/
│   ├── prisma.config.ts             Prisma CLI config (reads apps/server/.env)
│   ├── .env.example                 copy to .env: DATABASE_URL, PORT
│   └── src/  main.ts, http-setup.ts (/api prefix, CORS_ORIGINS, TRUST_PROXY), client-ip.ts (CLIENT_IP_HEADER), app.module.ts, health/, pathogens/,
│             database/ (DatabaseModule: one shared PrismaClient or null → in-memory stores),
│             auth/ (register/login/me, JWT guards, RolesGuard + @Roles, @CurrentUser), users/ (UserStore, admin list),
│             scenarios/ (service + validation, ScenarioStore: Prisma or in-memory, owners),
│             covid/ (M5: CovidStore Prisma/in-memory, OWID CSV parser, weekly series, β estimate, import on start),
│             regions/ (fills regions + region_links from the engine on start), generated/ (git-ignored)
│   (data/covid/ next to src/: OWID snapshot for Macedonia, CC BY 4.0, + README on how to refresh it)
├── packages/engine/                @viralnet/engine (shared by web AND server)
│   └── src/  rng, types, pathogens, interventions, seir, ensemble, cities, world, game, fit (β from real data), *.spec.ts
├── docker-compose.yml              local PostgreSQL 17 (container viralnet-db)
├── render.yaml                     Render Blueprint: hosts the API (free plan), database on Neon
├── docs/                           specification.md, decisions.md, screenshots/
├── .github/                        ci.yml, deploy-pages.yml (manual only, Netlify is the host), PR + issue templates, CODEOWNERS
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
npm run test:db        # Prisma store tests against the real database
npm run db:down        # stop PostgreSQL
npm run build:server   # engine + API production build (what Render runs)
npm run start:server   # prisma migrate deploy, then the built API (what Render runs)
```

Current test count: engine 31, server 44 unit + 15 API + 16 database, web 41, browser (Playwright) 55. Never lower it; add tests with new logic.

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
- Auth: `JwtAuthGuard` (must be logged in), `OptionalJwtGuard` (guests allowed, `user` set if a token is sent), `RolesGuard` + `@Roles('admin')`, `@CurrentUser()`. Env: `JWT_SECRET` (required in production), `ADMIN_EMAILS` (comma-separated, those emails become admins on register). Logout is client-side (stateless JWT). Scenarios with an owner can be deleted only by the owner or an admin; guest scenarios by anyone with the link. `GET /api/scenarios` (all) is admin-only.
- `.env` is loaded with Node's built-in `process.loadEnvFile()` (no dotenv). Tables are snake_case (`@@map`), fields camelCase.
- On start the API fills reference data: `pathogens` from the engine presets, `regions` + `region_links` from the engine cities (`regions/`), and `covid_daily` from `apps/server/data/covid/` when the table has no rows for the country (`covid/`). No manual seeding is needed on Render/Neon.
- In Claude's cloud sandbox `prisma migrate dev` refuses to run (non-interactive). Create a migration with `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` into a new `prisma/migrations/<timestamp>_<name>/migration.sql`, then `prisma migrate deploy`.
- Global HTTP setup lives in `http-setup.ts` (`configureHttp`): `/api` prefix, CORS (localhost always + `CORS_ORIGINS`, comma-separated, `*` = one host-name part for Netlify previews) and `TRUST_PROXY` (proxy hops for `req.ip`, for hosts that need it). The login/register rate limit counts per visitor with `clientIp()` (`client-ip.ts`): the header named in `CLIENT_IP_HEADER` (on Render `cf-connecting-ip`, set by Cloudflare, can't be faked), otherwise `req.ip`. **Never rate-limit on `X-Forwarded-For` on Render:** Render and Cloudflare keep whatever the visitor puts there. Verified live (2026-12-21): the 11th wrong login gets 429 even with a faked `X-Forwarded-For`, and a faked `CF-Connecting-IP` gets 403 from Cloudflare. `/api/health` shows `clientIpFrom: "header"` when it works. To test the limit from Claude's cloud sandbox, send all requests over **one** connection (`curl … --next …`): the sandbox gets a new outgoing IP for every new connection.

### Design
- Dark "mission control" look. Use the tokens in `styles.css` (`--panel`, `--border`, `--accent`, `--brand`…) and the state colours from `core/theme.ts` (S blue, E amber, I red, R green, D grey, V purple). Reuse shared classes (`.btn`, `.panel`, `.kpi`, `.seg`, `.badge`) before writing new CSS.
- Component CSS budget: warning 12 kB, error 24 kB.
- **Loading speed** (Dec 2026): pages must not jump while they load (`e2e/loading.e2e.ts`, layout shift below 0.1). The footer waits for the first page (`showFooter` in `app.ts`), and a page that waits for data keeps the room free (`.loading` on `/data`). Import ECharts only through `shared/echarts.ts` (lazy `import()` in `vn-chart`), never directly, or it ends up in the page's first download again.
- Must work at **390 px wide** (phones), with keyboard, and with `prefers-reduced-motion`.
- **Accessibility (WCAG 2.2 AA)** is checked by `apps/web/e2e/a11y.e2e.ts`: axe-core on home, Lab, /data, login and register, in both themes, at 1280 and 390 px, plus keyboard tests. Keep it at zero problems; add a new page to its `PAGES` list. Rules that came out of the pass (Dec 2026): every control has a name that contains its visible text (axe `label-content-name-mismatch`), so prefer visible text + `.sr-only` over an `aria-label` that repeats it; hide things on phones with the `.sr-only` rules, not `display:none`, when they are a link's only name (the logo); a group of choices with `role="radio"` gets a roving `tabindex` and arrow keys (Lab disease picker); sliders (`vn-slider`) set `aria-valuetext` to the shown value; charts (`vn-chart`) have `role="img"` + a label and no animation with reduced motion; text on a part that stays dark needs `.theme-dark` so its colours pass contrast in the light theme.
- **"Skip to content"** calls `skipToContent()` in `app.ts` (focuses `<main tabindex="-1">`). Never use a plain `href="#id"` link for in-page jumps: `<base href="/">` turns it into `/#id`, which opens the home page.
- **Light and dark theme** (`core/color-scheme.ts`, Dec 2026). Dark is the default. Never hard-code dark-only colours (`#0a0f17`, `rgba(255,255,255,…)` hovers…) in page CSS: use the tokens (`--hover`, `--subtle`, `--input-bg`, `--track`, `--shadow`, `--bad-text`…), which `:root[data-theme='light']` in `styles.css` swaps. Charts get axis/grid/tooltip colours from `ChartText.colors` (`ColorScheme.chartColors()`), so their `computed` options rebuild when the theme changes. A part that must stay dark gets the class `.theme-dark` (landing hero); the Command Center map is dark-only (`ColorScheme.forceDark`, set by the app shell on `/command`).

### Hosting / deploy
- Netlify builds `npm run build -w @viralnet/web`, publishes `apps/web/dist/web/browser`, package directory `apps/web`.
- The **Netlify "Angular Runtime" plugin was removed on purpose** (it has a monorepo bug and only adds SSR). Do not re-add it.
- No server-side rendering for now. It is a **future option** (e.g. for link previews), not needed now.
- Project visibility on Netlify must be **Public** (new Netlify projects start private).
- `apps/web/public/_redirects` keeps deep links (`/lab`, `/command`) working after refresh.
- **API on Render** (free, `render.yaml` Blueprint, service `viralnet-api`, region Frankfurt, deploys `master` when `apps/server`, `packages/engine` or dependencies change). Build `npm ci --include=dev && npm run build:server`, start `npm run start:server` (runs `prisma migrate deploy` first, because Render's pre-deploy command is paid-only). Free instances **sleep after 15 min**; the first request takes ~1 min, so open `/api/health` before a demo.
- **Database on Neon** (free, Frankfurt), not Render Postgres (free Render databases are deleted after 30 days). Use the **direct** connection string (pooling off) as `DATABASE_URL`: Prisma migrations need a direct connection.
- Render variables: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET` (generated by Render), `ADMIN_EMAILS`, `CORS_ORIGINS`, `CLIENT_IP_HEADER=cf-connecting-ip`. Netlify needs none: the API address is `apiUrl` in `apps/web/src/environments/environment.ts`.

---

## 6. Git workflow (details in CONTRIBUTING.md)
- Never commit straight to **`master`**. Branch per task: `feat/…`, `fix/…`, `docs/…`, `refactor/…`.
- Conventional Commits in English: `feat(lab): export results as PDF`, `fix(command): …`.
- PR → CI green → **the other team member reviews and approves** → Squash and merge. Ivo uses **GitHub Desktop**.
- Every PR mentions the requirement it implements (`FR-07`) and closes its issue.
- When you (Claude) finish a task: run `npm test` and `npm run build`, then summarise what changed and give a ready commit message.

---

## 7. Requirements (from the approved spec)

| ID | Module | Requirement | Status |
| --- | --- | --- | --- |
| FR-01 | M1 Auth | Register/login with email + password (JWT), logout | ✅ built by Claude at Ivo's request (2026-12-18); owner Konstantin reviews and takes over |
| FR-02 | M1 Auth | Profile: simulation history, saved scenarios, achievements | 🟡 profile + saved scenarios done; run history in the API, not shown yet; achievements missing |
| FR-03 | M2 Lab | Scenario: pathogen (β/R₀, incubation, infectious period, IFR), population, initial infected | ✅ + share already immune at the start (`initialImmune`, Dec 2026) |
| FR-04 | M2 Lab | Measures on a timeline (masks, distancing, schools, lockdown, vaccination) | ✅ |
| FR-05 | M2 Lab | Many runs + uncertainty band | ✅ (5–200 runs, Web Worker) |
| FR-06 | M2 Lab | Compare up to 3 scenarios | ✅ |
| FR-07 | M2 Lab | Save, share by link, export CSV and PDF | ✅ share link, CSV, PDF, save to server + short link `/lab?id=CODE` (Dec 2026) |
| FR-08 | M3 Command | Map by municipality with real population and links | 🟡 20 largest cities, approximate populations |
| FR-09 | M3 Command | Budget, measures, virus mutations, hospital capacity per city | ✅ mutations added by Konstantin (2026-12-14) |
| FR-10 | M3 Command | End of game with result and leaderboard | 🟡 result done, leaderboard missing |
| FR-11 | M4 Multi | Lobby and rooms with invite code | ⏭ Phase 3 |
| FR-12 | M4 Multi | 1v1 real time, server runs the simulation | ⏭ Phase 3 |
| FR-13 | M4 Multi | Spectators and move history | ⏭ Phase 3 |
| FR-14 | M5 Data | Import COVID-19 data for Macedonia (Our World in Data) | ✅ OWID snapshot imported into `covid_daily` on start (Dec 2026) |
| FR-15 | M5 Data | Estimate β from real data; simulation vs reality chart | ✅ `/data`: β/R₀ from a wave's growth (API + engine `fit.ts`), simulation vs reality, "already immune" share for later waves (R₀ = Rₜ/(1−immune)), deaths vs the model's deaths (Dec 2026) |
| FR-16 | M6 Admin | CRUD pathogens and regions | ⏭ Phase 4 |
| FR-17 | M6 Admin | Manage users and roles | 🟡 admin can list users (`/admin`); changing roles missing |
| FR-18 | M6 Admin | Activity overview | ⏭ Phase 4 |

Non-functional: simulation in a Web Worker (✅), responsive (✅), MK/EN (✅) + light/dark theme (✅ Dec 2026), keyboard & WCAG AA (✅ on home, Lab, /data, login, register: axe + keyboard tests in CI, Dec 2026; Command Center start screen also passes axe, in-game not checked), bcrypt + JWT + validation + rate limiting (✅ on auth), TypeScript + Vitest + Playwright + CI (✅ Dec 2026), deployed online (✅ web on Netlify + API on Render).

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
1. Leaderboard (FR-10): full plan in Phase 2 below.
2. Light Command Center (NFR-03): full plan in Phase 2 below.
3. Profile (FR-02): show the run history (the API has it: `GET /api/scenarios/:id/runs`), then achievements.
4. Admin (FR-16–18): change roles, edit pathogens and regions, activity overview.
5. Real vaccine escape (FR-09 follow-up): full plan in Phase 2 below.
6. Multiplayer (FR-11–13): the biggest part, only when the rest is done.

**Phase 0 — setup, spec, demo** ✅ done (Dec 2026)

**Phase 1 — core (next)**
1. ✅ `docker-compose.yml` with PostgreSQL; Prisma in `apps/server`; schema from `docs/specification.md` §7 (all 12 tables) — Dec 2026.
2. ✅ `ScenariosService` on Prisma through `ScenarioStore` (same method contract, now async) — Dec 2026. `pathogens` and `regions` are filled from the engine on start; runs are saved to `simulation_runs` (the Lab runs every saved scenario on the server too and shows that the result is the same).
3. ✅ Auth (Dec 2026, built by Claude at Ivo's request; Konstantin owns it and reviews it): register/login/logout, bcrypt, JWT, roles, rate limit; Angular: `/login`, `/register`, `authGuard`, `adminGuard`, `authInterceptor`, `/profile`, `/admin` (users list). Konstantin's next: achievements + run history on the profile, role changes in admin.
4. ✅ Lab ↔ API (Dec 2026): "Save to server" with a short link `/lab?id=CODE`, "My scenarios" (from this browser, localStorage), PDF report. Shown only when `environment.apiUrl` is set (dev), hidden on Netlify until step 5. After auth: scenarios belong to the logged-in user.
5. ✅ Host the API (Dec 2026, Ivo chose Render + Neon, both free): `render.yaml`, CORS/proxy settings, `start:server`. Live at https://viralnet-api.onrender.com/api (health: `/api/health`). `environment.ts` points the Netlify site at it, and `main.ts` pings `/health` on page load so the sleeping free instance starts waking early.

**Phase 2 — MVP complete**
- ✅ Lab: PDF export (FR-07), done Dec 2026.
- **Command: leaderboard saved on the server (FR-10, Command owner = Konstantin).**
  This is a suggested design. Konstantin (and his Claude): check it, and if there is a better option, use that instead. Write the choice in `docs/decisions.md`.
  **Main idea: the server replays the game, and the browser never sends a score.** The engine is deterministic (same seed → same epidemic; mutations use their own RNG), so the browser sends only the setup and the list of moves. The server runs the same engine and calls `scoreGame` itself. Nobody can post a fake score from the browser console, and it is the same "server is the referee" idea that Phase 3 multiplayer needs anyway.
  1. Engine, `packages/engine/src/game.ts`: add `replayGame(config: GameConfig, moves: { day: number; policyId: PolicyId }[]): GameState`. It calls `createGame`, then for each day applies that day's moves in order with `togglePolicy` and calls `stepGame`, until `status === 'over'`. If `togglePolicy` refuses a move (`locked`, `budget`, `over`), the game is invalid. Test: a game played step by step and its replay give the same `scoreGame` result.
  2. Web, `features/command/game.service.ts`: record every successful toggle as `{ day: game.world.day, policyId }`, in order. On the end screen, if logged in, show "Submit to leaderboard", which sends `{ pathogenId, originCityId, difficulty, seed, moves }`.
  3. Server: a `leaderboard` module with a store interface + Prisma and in-memory implementations, like `ScenarioStore`, with contract tests.
     - `POST /api/leaderboard` (`JwtAuthGuard` + throttle): validate (known pathogen preset and city, difficulty, whole-number seed, at most ~200 moves, days 0–180), replay with the engine, save the server's score.
     - `GET /api/leaderboard?difficulty=normal&limit=20` (public): each user's best game, sorted by score, then fewer deaths, then the earlier date.
     - Storage: `game_sessions` (mode `solo`, status `finished`) + `game_players` (side `ministry`, `score`) + `game_events` (one row per move) already exist. They have no columns for difficulty, seed, origin city, grade or end reason, so add a migration (for example `config` and `result` JSONB columns on `game_sessions`) or a separate `leaderboard_entries` table.
  4. Web UI: a lazy `/leaderboard` route (title = dictionary key, MK + EN) and/or a top-10 on the end screen. Tabs per difficulty (`.seg`), your own row highlighted, `httpResource`. Hidden when `apiUrl` is `''`, like the other server features.
  5. Optional, **daily challenge:** everyone gets the same seed, disease and starting city each day (seed from the date). Scores from random games are less fair, because some outbreaks are easier than others.
  6. Tests: engine replay; server validation and replay (a changed move list must not keep its score); API test for submit + list; a web component test. Add rows to the README's Angular concepts table for anything new.
- **Command: real vaccine escape for the "escape" variant (FR-09 follow-up, Command owner = Konstantin).**
  Today the escape variant only halves the *speed* of vaccination (`computeModifiers` in `packages/engine/src/game.ts` multiplies `vaccinationRate` by `game.vaccineEfficacy`). People who were already vaccinated stay fully protected, which is not what vaccine escape means. In the engine, vaccination moves people straight from S to R, and `V` counts them (they are inside `R`). Fix:
  1. `packages/engine/src/world.ts`: add `vaccineEfficacy` to `StepModifiers` (default `1` in `NO_MODIFIERS`). In `stepWorld`, keep `vaccinated = binomial(S − newExposed, vaccinationRate)`, then `immune = binomial(vaccinated, vaccineEfficacy)`; only `immune` move from S to R and are added to `V` (don't name the variable `protected`, it's a reserved word in strict mode).
  2. `computeModifiers`: stop scaling `vaccinationRate`; set `mods.vaccineEfficacy = game.vaccineEfficacy` instead.
  3. `maybeMutate`: when an `escape` variant appears, move about half of each city's vaccinated people (`V`) from R back to S (binomial with the mutation RNG), and lower `V` by the same number. Optional, decide as a team: also move a smaller share of people who recovered from infection.
  4. UI and news: the texts "the vaccine is 50% less effective" and "it partly escapes the vaccine" stay correct. Optionally add how many people lost protection to the news item (MK + EN).
  5. Tests in `engine.spec.ts`: an escape returns about half of `V` to S; S+E+I+R+D always equals the population; after an escape the same vaccination speed protects fewer people per day; the existing mutation tests and "acting saves lives" still pass. The do-nothing baseline has no vaccination, so "lives saved" stays fair.
  Then update the FR-09 entry in `docs/decisions.md`.
- Replace approximate populations with official State Statistical Office data; consider all 80 municipalities (FR-08).
- ✅ Light/dark theme toggle (NFR-03), Dec 2026. The Command Center stays dark for now (plan below).
- **Command: light theme (NFR-03 follow-up, Command owner = Konstantin).**
  Every page switches between light and dark except `/command`, which looks odd next to the rest. Today the app shell keeps it dark on purpose: `app.ts` sets `ColorScheme.forceDark` on `/command`, `app.html` hides the sun/moon button there, and the early script in `apps/web/src/index.html` skips `/command`. Suggested steps (check them, and use a better way if you find one):
  1. `features/command/command.css`: replace the ~30 hard-coded colours with the tokens from `styles.css` (`--bg`, `--panel`, `--border`, `--hover`, `--subtle`, `--track`, `--overlay`, `--shadow`, `--bad-text`…). Keep the state colours (S/E/I/R/D/V) and the accent. The page background (`#04060a` + grid lines in `rgba(255,255,255,0.018)`) becomes `var(--bg)` + grid lines in `var(--subtle)`. Panels `#1a2331`/`#141c28` → `var(--panel)`/`var(--subtle)`; white text `#fff` → `var(--text)`.
  2. `map-view.ts` (deck.gl): its colours are RGB arrays, not CSS, so tokens don't reach them. Add a `MAP_COLORS = { dark, light }` table in `core/theme.ts` next to `CHART_COLORS` (land fill + edge, Macedonia fill + edge, lakes, travel arcs, idle dots, labels + label outline, tooltip background/border/text). Inject `ColorScheme` and read `MAP_COLORS[scheme.effective()]` where the layers are built, so the map redraws when the theme changes. Light idea: land `#e6ebf1`, Macedonia `#f7f9fb` with an accent edge, lakes `#bfe3f2`, labels dark with a white outline, columns keep the prevalence colours.
  3. `command.ts`: the ECharts tooltip colours (`rgba(12,17,26,0.96)`, `#273345`) → `ColorScheme.chartColors()`, like `lab-charts.ts`; the grade colours can stay. `command.html`: the inline `color: #ff6b81` → a class with the I state colour.
  4. Turn it on: remove the `forceDark` effect from `app.ts` (then `forceDark` itself, if nothing else uses it), show the button on `/command` in `app.html`, and drop the `/command` check from the script in `index.html`. Update the Design rule in §5.
  5. Check both themes at 1280 px and 390 px (the map, the side panels, the end screen, the news ticker). Keep `command.css` under the 12 kB warning (it is 10 kB now).
  6. Test: a unit test that `MAP_COLORS` has the same keys for both themes, and a `color-scheme.spec.ts` case if `forceDark` changes.

**Phase 3 — multiplayer (the "wow" for the presentation)**
- Socket.IO gateway in NestJS; server runs `stepGame` with the shared engine (no cheating).
- "Virus vs Ministry" 1v1 with lobby + room codes + spectators (FR-11–13).
- **Audience mode:** QR code on the projector, everyone in the room joins from their phone as a municipality mayor and votes on measures live; test with 20–30 phones before the presentation.

**Phase 4 — real data + admin**
- ✅ Import OWID COVID-19 data for Macedonia into `covid_daily`; estimate β; chart simulation vs reality (FR-14–15), Dec 2026. The β method is the growth-rate fit described in `docs/decisions.md` (2026-12-21); if the earlier data-science notebook used another method, compare them before the presentation. ✅ Also done (Dec 2026): deaths vs the model's deaths (IFR slider) and an "already immune" share for later waves (suggested from the cases reported before the wave). Possible next step: more countries.
- Admin panel: pathogens, regions, users, activity (FR-16–18).

**Phase 5 — finish**
- ✅ Playwright browser tests in CI (Dec 2026). ✅ Accessibility pass on Ivo's and shared pages (Dec 2026); Konstantin can add `/command` (in game), `/profile` and `/admin` to `e2e/a11y.e2e.ts`.
- ✅ Performance pass (Dec 2026): no layout shift, ECharts loaded after the text, `robots.txt`. ✅ README and screenshots of Ivo's and shared pages; `command.png` and `end-screen.png` are from 14 Dec, retake them when the Command Center is final.
- Suggested last step, when everything for version 1.0 is merged: change `footer.demo` in `dictionary.ts` from "Demo version 0.1" and create the GitHub Release `v1.0.0` (a label only; it deploys nothing).
- No presentation is planned (§10). If the professor asks for one: start with the real COVID curve for Macedonia → live demo → audience mode with the whole room → architecture → who built what. Keep a backup video.

---

## 10. Known gaps and open questions
- **Dates (Ivo, 2026-12-22):** the course has given no deadline and there is no presentation. Ivo's own goal is to have the project finished by **Wednesday 2026-12-23, in the evening**. The approved specification (§10) still mentions a live demo and a presentation at the end.
- City populations are rounded approximations (2021 census); disease parameters are illustrative.
- The spec planned Angular Material + Tailwind, NgRx SignalStore and Transloco; the demo uses custom CSS, signal services and its own i18n. Adopt those only if they clearly help (see `docs/decisions.md`).

---

## 11. Working with Ivo
- Explain in simple, clear English; he also reads Macedonian. UI text is Macedonian-first.
- He is on **Windows** and commits with **GitHub Desktop**; give PowerShell commands when commands are needed.
- Prefer finishing work end to end (code + tests + build passing) over partial snippets, and say plainly what you could not do.

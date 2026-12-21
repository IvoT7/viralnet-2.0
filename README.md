# ViralNet 2.0

**Симулирај ја следната пандемија. · Simulate the next pandemic.**

ViralNet е веб-платформа за симулација на ширење на епидемии, проект по предметот *Интернет програмирање* на Универзитет Американ Колеџ Скопје (2026/27). Корисникот може да експериментира со болести и мерки во **Лабораторијата**, или да го преземе Министерството за здравство и да ја води Македонија низ криза во **Командната сала** — 3D мапа со 20 градови поврзани со патувања.

ViralNet is an epidemic simulation platform built with **Angular 22**, a **NestJS** API and one **shared TypeScript SEIR engine** that runs both in the browser (Web Worker) and on the server.

![Command Center](docs/screenshots/command.png)

| Simulation Lab | Landing page | End report |
| --- | --- | --- |
| ![Lab](docs/screenshots/lab.png) | ![Landing](docs/screenshots/landing.png) | ![End screen](docs/screenshots/end-screen.png) |

> **Live demo: https://viralnet-mk.netlify.app** · Demo 0.1 (Phase 0)

---

## What works in this demo

**Command Center** (`/command`) — the game
- 3D map of North Macedonia (deck.gl / WebGL2) with 20 cities; column height = active infections, colour = % infected
- Travellers move between cities along the busiest routes (gravity model); red dots carry the virus
- 9 measures with a daily cost and an effect on public trust; low trust makes people follow rules less
- Budget, hospital capacity per city (overloaded hospitals pulse red and raise mortality), vaccine unlocks on day 60
- Virus mutations: the more people are infected, the likelier a new variant (faster, deadlier or vaccine-escaping); testing & tracing halves the chance
- Live news ticker, speed controls (Space = pause, 1/2/3 = speed), city details, most-affected ranking
- End screen with grade S–F and **lives saved compared with doing nothing**

**Simulation Lab** (`/lab`)
- 6 diseases (COVID-19, flu, measles, SARS, Ebola, Alpha-X from our first-semester project) or custom R₀, incubation, infectious period, IFR
- Measures on a timeline (masks, distancing, schools, lockdown, vaccination) + quick scenarios
- 5–200 stochastic runs in a **Web Worker**: median curves with a 10–90% uncertainty band, Rt chart
- Pin up to 3 scenarios and compare, share a scenario as a link, export CSV
- Save to the server (short link, PDF report); the server then runs the saved scenario with the same engine and the Lab shows that it got the same result

**Real data** (`/data`) — COVID-19 in North Macedonia
- Weekly reported cases and deaths 2020–2024 from Our World in Data (WHO), stored in PostgreSQL (`covid_daily`)
- Pick a wave (or any weeks): the API fits the growth rate and turns it into β and R₀ for our engine
- Our simulation of that wave next to what really happened, with "what if" sliders (R₀, share of infections reported) and a button to open it in the Lab

**Everywhere:** Macedonian / English switch without reload, light / dark theme, responsive down to phones, keyboard friendly, reduced-motion support.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Angular 22 (standalone components, signals, zoneless), TypeScript, RxJS, Reactive Forms |
| Visuals | deck.gl (3D map), Apache ECharts (charts), Canvas 2D (landing animation) |
| Engine | `@viralnet/engine` — stochastic SEIR-D + multi-city model + game rules, pure TypeScript |
| Backend | NestJS 12 (Express), REST API |
| Database | PostgreSQL 17 (Docker) + Prisma 7 |
| Tests | Vitest (engine, server, web), Supertest (API) |
| CI/CD | GitHub Actions (tests on every push and PR), Netlify (auto-deploy from `master`) |
| Auth | JWT + bcrypt, roles (user/admin), rate-limited login |
| Next phases | Socket.IO (multiplayer & audience mode) |

## Project structure

```text
viralnet/
├── apps/
│   ├── web/                    Angular app
│   │   └── src/app/
│   │       ├── core/           i18n (MK/EN), theme colours + light/dark switch, title strategy
│   │       ├── shared/         chart, slider form control, directives, toasts
│   │       └── features/
│   │           ├── landing/    home page + live particle simulation
│   │           ├── lab/        Simulation Lab + Web Worker
│   │           ├── data/       Real data: COVID-19 in North Macedonia vs the model
│   │           └── command/    Command Center: 3D map, game service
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
| GET | `/api/users` | All users, **admin only** |
| GET | `/api/pathogens` | Disease presets (from the shared engine) |
| GET | `/api/pathogens/:id` | One disease |
| GET | `/api/scenarios` | All scenarios, **admin only** |
| GET | `/api/scenarios/mine` | The logged-in user's scenarios |
| POST | `/api/scenarios` | Save a scenario (validated): `{ name, pathogen?, config }`; with a token it belongs to you |
| GET | `/api/scenarios/:id` | One scenario (by id or share code) |
| GET | `/api/scenarios/:id/runs` | Earlier server runs of the scenario (`simulation_runs`) |
| POST | `/api/scenarios/:id/run?runs=50` | Run it on the server, saves and returns the summary |
| DELETE | `/api/scenarios/:id` | Delete (owned scenarios: only the owner or an admin) |
| GET | `/api/covid` | Countries with real data (now `MKD`) |
| GET | `/api/covid/MKD` | Weekly reported cases and deaths, with source and licence |
| GET | `/api/covid/MKD/estimate?from=2020-09-27&to=2020-11-08` | Growth rate, doubling time, β and R₀ for those weeks (optional `incubationDays`, `infectiousDays`) |
| POST | `/api/covid/MKD/import` | Import the bundled data file again, **admin only** |

## Angular concepts → where we used them

| Concept | Where |
| --- | --- |
| Standalone components, `OnPush`, zoneless | every component |
| Signals, `computed`, `effect`, `input()`, `output()` | `game.service.ts`, `lab.ts`, `map-view.ts`, `count-up.directive.ts`, `features/data/data.ts`, `core/color-scheme.ts` |
| New control flow `@if` / `@for` / `@switch` / `@empty` | all templates |
| Router: lazy `loadComponent`, view transitions, component input binding (`?s=` / `?id=` links, route `data` → `mode` input) | `app.routes.ts`, `app.config.ts`, `lab.ts`, `auth-page.ts` |
| Route guards (functional `CanActivateFn`) | `authGuard`, `adminGuard`, `guestGuard` in `core/auth/auth.guards.ts` |
| HTTP interceptor (functional) | `core/auth/auth.interceptor.ts` adds the JWT, logs out on 401 |
| `httpResource` (signal-based HTTP) | `features/profile/profile.ts`, `features/admin/admin.ts`; with query params that follow signals and `hasValue()` / `error()` states in `features/data/data.ts` |
| `@let` template variables | `features/data/data.html` |
| Theming with signals + CSS custom properties (`<html data-theme>`) | `core/color-scheme.ts` (light/dark, saved in localStorage), tokens in `styles.css` |
| Custom `TitleStrategy` (translated tab titles) | `core/i18n/title-strategy.ts` |
| Dependency injection: root services + component-scoped providers | `I18n`, `ToastService`, `Auth`, `GameService`, `SimulationService` |
| Reactive Forms: `FormGroup`, `FormArray`, cross-field validators | `features/lab/lab.ts`, `features/auth/auth-page.ts` (`passwordsMatch`) |
| Custom form control (`ControlValueAccessor`) | `shared/slider-field.ts` |
| Custom pipes | `t`, `loc`, `num` in `core/i18n/pipes.ts` |
| Custom directives | `vnCountUp` (animated numbers), `vnReveal` (scroll reveal) |
| HttpClient | map geometry in `map-view.ts`; REST calls in `features/lab/scenario-api.ts` |
| `InjectionToken` + environment files (`fileReplacements`) | `core/api/api-url.ts`, `src/environments/` (API URL per build) |
| Component communication with `input()` / `output()` | `vn-saved-scenarios` (presentational) ↔ `lab.ts` (does the HTTP calls) |
| `viewChild()` signal queries | `lab.ts` reads the `vn-chart` components to put the charts in the PDF |
| Lazy `import()` of a library | jsPDF is loaded only when you press PDF (`pdf-report.ts`) |
| RxJS | `valueChanges` + `debounceTime`, router events → `toSignal`, `finalize` on HTTP saves |
| Web Worker | `features/lab/simulation.worker.ts` |
| Unit tests | `*.spec.ts` (Vitest), `HttpTestingController` for HTTP, `TestBed.createComponent` for components, `TestBed.overrideComponent` to swap the chart for a stub (`features/data/data.spec.ts`) |

## Deploy

The frontend is hosted on **Netlify** (project `viralnet-mk`): every push to `master` rebuilds and publishes https://viralnet-mk.netlify.app.

| Netlify setting | Value |
| --- | --- |
| Build command | `npm run build -w @viralnet/web` |
| Publish directory | `apps/web/dist/web/browser` |
| Package directory | `apps/web` |
| Angular Runtime plugin | removed on purpose (no SSR; see `docs/decisions.md`) |
| Project visibility | Public |

`apps/web/public/_redirects` makes deep links such as `/lab` work after a refresh. A manual GitHub Pages workflow also exists in `.github/workflows/deploy-pages.yml`.

### API hosting (Render + Neon, both free)

The API runs on **Render** (free web service, Frankfurt) and its database on **Neon** (free PostgreSQL, Frankfurt). Everything Render needs is in [`render.yaml`](render.yaml) (a Render Blueprint): build `npm ci --include=dev && npm run build:server`, start `npm run start:server` (applies new Prisma migrations, then starts the API), health check `/api/health`. It redeploys by itself when `apps/server`, `packages/engine` or the dependencies change on `master`.

One-time setup:

1. **Neon:** create a project (region *AWS Europe Central 1, Frankfurt*). In **Connect**, turn **Connection pooling off** and copy the connection string.
2. **Render:** **New → Blueprint**, pick this repository, branch `master`. Render asks for `DATABASE_URL` (paste the Neon string) and `ADMIN_EMAILS`; `JWT_SECRET` is generated.
3. When the first deploy is green, put the API address in `apps/web/src/environments/environment.ts` (`apiUrl`), so Netlify shows login and "Save to server". Ours: **https://viralnet-api.onrender.com/api** (`/api/health` shows the status).

| Render variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon connection string (direct, not pooled) |
| `JWT_SECRET` | generated by Render |
| `ADMIN_EMAILS` | comma-separated emails that become admins when they register |
| `CORS_ORIGINS` | `https://viralnet-mk.netlify.app,https://*--viralnet-mk.netlify.app` (live site + deploy previews) |
| `CLIENT_IP_HEADER` | `cf-connecting-ip`: the login rate limit counts per visitor with Cloudflare's header, which can't be faked (`/api/health` shows `clientIpFrom: "header"`) |
| `NODE_ENV` | `production` |

On the free plan the API **sleeps after 15 minutes** without visitors; the next request wakes it in about a minute. Open `/api/health` a minute before a demo.

## Roadmap

| Phase | Content | Status |
| --- | --- | --- |
| 0 | Setup, specification, this demo | ✅ Done |
| 1 | Engine, auth (JWT), layout, PostgreSQL | ✅ Engine, database, auth, Lab ↔ API, API hosted on Render + Neon |
| 2 | MVP: Simulation Lab + Command Center | 🔄 Playable in the demo; light/dark theme ✅ |
| 3 | Multiplayer "Virus vs Ministry" + audience mode (QR) | ⏭ Next |
| 4 | Real COVID-19 data for North Macedonia + admin panel | 🔄 Real data ✅ (`/data`); admin panel next |
| 5 | End-to-end tests, polish, presentation | ⏭ |

Full specification (Macedonian): [docs/specification.md](docs/specification.md) · Decisions: [docs/decisions.md](docs/decisions.md) · Guide for Claude Code: [CLAUDE.md](CLAUDE.md)

## Team

| | Owns |
| --- | --- |
| **Иво Сарџовски-Теовски** | Engine, Simulation Lab, real data, database, DevOps |
| **Константин Пандиловски** | Command Center, multiplayer, auth & profiles, admin |

How we work together: [CONTRIBUTING.md](CONTRIBUTING.md)

## Data & disclaimer

- Country borders and lakes: [Natural Earth](https://www.naturalearthdata.com/) (public domain), simplified.
- COVID-19 cases and deaths for North Macedonia: [Our World in Data](https://github.com/owid/covid-19-data) (based on WHO figures), **CC BY 4.0**. Snapshot and notes in `apps/server/data/covid/`.
- City populations are rounded approximations of the 2021 census; Phase 2 switches to official State Statistical Office data for all municipalities.
- Disease parameters are rounded, illustrative values. **This is an educational simulation, not a forecast.**

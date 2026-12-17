# Decisions

Every important decision about ViralNet 2.0, newest first. Add an entry whenever the team decides something that changes the plan, the stack or the scope — whether it was decided in a meeting, in Claude Code or in the Claude Project chat.

Claude Code adds entries here automatically and tells Ivo with a 📌 **Decision logged** message, which Ivo copies to the Project chat (see `CLAUDE.md` §5 "Decisions").

Format: **date — decision.** Why. *(Status)*

---

### 2026-12-17 — Every project-wide decision is logged here and reported to Ivo
Ivo plans in a Claude Project chat that cannot see the repo, and codes in Claude Code. To keep both in sync, Claude Code logs each project-wide decision here and ends its reply with a 📌 "Decision logged" line that Ivo copies to the Project chat. Rule in `CLAUDE.md` §5. *(Active)*

### 2026-12-17 — Code is written in Claude Code; planning stays in the Claude Project chat
Claude Code works directly in the repo, runs tests and builds, and fits the branch/PR workflow. The Project chat keeps the big picture (spec, professor, hosting, reviews). Important decisions from either place are recorded **here**. *(Active)*

### 2026-12-17 — No server-side rendering (SSR) for now
The app runs fully in the browser; nothing needs SSR yet. SSR stays a **future option**, e.g. for link previews when a scenario link is shared. *(Revisit in Phase 2–3 if link previews matter)*

### 2026-12-17 — Host the frontend on Netlify (`viralnet-mk`), without the Angular Runtime plugin
- Live at https://viralnet-mk.netlify.app, built from `master` on every push.
- Settings: build `npm run build -w @viralnet/web`, publish `apps/web/dist/web/browser`, package directory `apps/web`.
- The Netlify **Angular Runtime** plugin was removed: in a monorepo it compares the publish folder relative to `apps/web` with Netlify's path relative to the repo root, so the build always fails. It only adds SSR, which we don't use. The app is still 100% Angular.
- `apps/web/public/_redirects` (`/* /index.html 200`) keeps deep links working.
- New Netlify projects are private by default → project visibility set to **Public**.
- The GitHub Pages workflow is kept for manual use only. *(Active)*

### 2026-12-17 — Default branch is `master`
The GitHub repo was created with `master`; CI and docs follow it. *(Active)*

### 2026-12-14 — Virus mutations in the Command Center (FR-09)
Added by Konstantin. A new variant becomes more likely the more people are infected (from day 20, at least 30 days apart, at most one of each kind). Each variant is either 30% more contagious, 60% more deadly, or halves how well the vaccine works. Testing & tracing halves the chance, so the measure matters more. The do-nothing baseline uses the same rules with its own random stream, so "lives saved" stays a fair comparison. Variants are named Alpha, Beta, Gamma. Checked 2026-12-17: about 1.7 variants per game without testing, about 1.1 with testing. Known simplification: the escape variant only slows vaccination down; people already vaccinated keep full protection. A proper fix is planned in `CLAUDE.md` §9, Phase 2. *(Done, follow-up planned)*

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
Enough for a convincing, fast game. Phase 2 replaces them with official State Statistical Office data, possibly all 80 municipalities. *(Temporary)*

### 2026-12-10 — Frontend in Angular
Course requirement for Internet Programming. *(Fixed)*

### 2026-12-10 — Professor approved ViralNet 2.0 as a team project (Ivo + Konstantin)
Approved after the specification was sent. Work is split by modules so each person owns frontend + backend of their part (see `CLAUDE.md` §8). *(Fixed)*

### 2026-11-12 — Specification sent to the professor
Full spec in `docs/specification.md` (Macedonian): 6 modules, 18 functional requirements, architecture, database model, work split, phases. *(Done)*

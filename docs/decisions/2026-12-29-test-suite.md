# A bigger test suite and stricter CI

2026-12-29. Built by Konstantin. CI and the engine are Ivo's parts, so he should look at those changes closely.

- **Coverage has a lower limit.** `npm run test:cov` counts every source file, also the ones no test opens, and fails below the limit in the config of each part. Before: engine 98%, server 64%, web 58% of the lines (the web number left out files that no test loaded). Now: 99%, 98% and 84%. When the coverage grows, raise the limit too.
- **All server tests count together** (`vitest.config.coverage.ts`): unit, API and PostgreSQL. The controllers and the database code looked untested before, because only the API and database tests use them.
- **Property tests (fast-check)** in the engine: hundreds of random epidemics and games must follow the same rules, for example that nobody is lost and that a replay gives the player's own score. When one fails, it prints the smallest example that breaks the rule.
- **Security tests for the API.** `security.e2e-spec.ts` has a list of every route and who may use it. A new route must be added there, or the test fails.
- **Two bugs found this way and fixed.** A number sent as an object (`{"days": {"toString": 0}}`) and a zero character in a text both gave error 500. Now they give 400. The zero character is refused for every HTTP request by `zero-character.guard.ts`, because PostgreSQL can't store it.
- **Every web test file starts clean** (`isolate` in `angular.json`). Without it, files in the same process share the modules they loaded, so a fake Socket.IO worked or not depending on how many processors the computer has. That is why the first run on GitHub failed and mine didn't.
- **A browser without WebGL** gets a translated message instead of the map, and the game goes on. Before, the map library threw an error. Firefox on GitHub's computers found it.
- **Other browsers run only the smoke tests** (`e2e/smoke.e2e.ts`): Firefox, WebKit (Safari's engine) and an iPhone size. The whole suite in all of them would take four times as long and mostly repeat the same checks.
- **The live site is checked every morning** with the same smoke tests (`live-check.yml`). They never save anything.
- **`npm audit` stops a pull request only for critical problems.** There are high ones now in packages that Prisma's command line brings in. The fix needs Prisma 8, which is a decision of its own.
- **Dependabot comes once a month**, because every change of `package-lock.json` uses Render's free build minutes.
- **Known limit:** on Windows the API tests sometimes stop with "Worker exited unexpectedly" (code 3221226505). It is a crash of the test runner and not a failed test: run them again. *(Active)*

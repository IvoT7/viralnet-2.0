# A guide for the first game, charts for admins, statistics on the profile

2026-12-28. Built by Konstantin.

- **The first game in the Command Center starts with a guide:** five short cards about the goal, the measures, the budget and trust, the map and the clock. The game waits while it is open, and everything stays clickable, so you can try a measure while you read about it. It is shown once per browser (`viralnet.guide` in localStorage). The "?" button opens it again.
- **Written by us, without a tour library.** It is one small component (`features/command/guide.ts`). The page marks the part a card talks about, and on a phone it scrolls there.
- **The admin page shows the last 30 days:** new users and games per day, as two charts and as a table. The server counts them from the existing data (`days` in `GET /api/admin/activity`), so the database did not change. A day is a day in Macedonia, like in the daily challenge.
- **The profile shows statistics of your submitted Command Center games:** average score, best score, lives saved, the score of each game and the best one per disease. The browser works them out from the list it already loads.
- **The average grade is the grade of the average score.** An average of the letters could show B next to 535 points, and a game with 535 points gets a C. The engine has `gradeOf(score)` for this now. *(Active)*

## Docs to update

- `README.md`: the guide, the admin charts and the statistics in the list of features.
- `CLAUDE.md`: `guide.ts`, `activity-charts.ts`, `profile-stats.ts`, `guide.e2e.ts` and `statistics.e2e.ts` in the repository map; FR-02 and FR-18 in the table.

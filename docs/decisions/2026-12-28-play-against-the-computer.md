# Virus vs Ministry against the computer

2026-12-28. Built by Konstantin. The game needed two people with accounts, so somebody who opened the site alone could not try it.

- **The computer plays by the same rules.** It runs on the server (`multiplayer/computer.ts`), sees the same game as a person and sends its moves through the same checks. It follows simple rules, with no AI service behind it.
- **No account needed.** A guest's game is not saved and ends when they leave. Guests can use at most 40 of the 100 rooms, so they can't lock out the others.
- **The difficulty means how hard it is for you.** The computer decides every 12, 6 or 2 days, and the Virus mutates sooner on a harder level. When you play the Virus, "hard" gives the Ministry the big budget and "easy" the small one. The numbers come from simulated games between different ways of playing.
- **Games against the computer are on the profile, but don't count for the achievement** "win a Virus vs Ministry game".
- **Changed for everybody: when the government falls, the Virus wins.** The Ministry could switch everything on, lose all trust around day 48 and win every time with about 619 points, because the game ended early with few deaths. It gets half of its score now.
- **Known limit:** with measles and Disease X the Ministry can almost never win. The form says so. Changing it would mean changing the diseases or the measures for all modes.
- **A lost connection:** players with an account and spectators come back into the game by themselves. *(Active)*

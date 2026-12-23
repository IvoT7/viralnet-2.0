import { Module } from '@nestjs/common';
import { leaderboardStoreProvider } from './leaderboard-store.provider.js';
import { LEADERBOARD_STORE } from './leaderboard.store.js';
import { LeaderboardController } from './leaderboard.controller.js';
import { LeaderboardService } from './leaderboard.service.js';

/** M3 Command Center leaderboard (Konstantin, FR-10). */
@Module({
  controllers: [LeaderboardController],
  providers: [LeaderboardService, leaderboardStoreProvider],
  // Achievements read the games too.
  exports: [LEADERBOARD_STORE],
})
export class LeaderboardModule {}

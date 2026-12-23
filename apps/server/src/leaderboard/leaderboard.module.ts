import { Module } from '@nestjs/common';
import { leaderboardStoreProvider } from './leaderboard-store.provider.js';
import { LeaderboardController } from './leaderboard.controller.js';
import { LeaderboardService } from './leaderboard.service.js';

/** M3 Command Center leaderboard (Konstantin, FR-10). */
@Module({
  controllers: [LeaderboardController],
  providers: [LeaderboardService, leaderboardStoreProvider],
})
export class LeaderboardModule {}

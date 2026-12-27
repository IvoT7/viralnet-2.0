import { Module } from '@nestjs/common';
import { achievementStoreProvider } from './achievements/achievement-store.provider.js';
import { AchievementsController } from './achievements/achievements.controller.js';
import { AchievementsService } from './achievements/achievements.service.js';
import { ActivityService } from './admin/activity.service.js';
import { AdminController } from './admin/admin.controller.js';
import { pathogenStoreProvider } from './admin/pathogen-store.provider.js';
import { PathogensAdminService } from './admin/pathogens-admin.service.js';
import { regionStoreProvider } from './admin/region-store.provider.js';
import { RegionsAdminService } from './admin/regions-admin.service.js';
import { AuthModule } from './auth/auth.module.js';
import { CovidModule } from './covid/covid.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { LeaderboardModule } from './leaderboard/leaderboard.module.js';
import { MultiplayerModule } from './multiplayer/multiplayer.module.js';
import { PathogensController } from './pathogens/pathogens.controller.js';
import { RegionsSync } from './regions/regions-sync.js';
import { scenarioStoreProvider } from './scenarios/scenario-store.provider.js';
import { ScenariosController } from './scenarios/scenarios.controller.js';
import { ScenariosService } from './scenarios/scenarios.service.js';

/**
 * Phase 1 API. Data is stored in PostgreSQL (Prisma) when DATABASE_URL is set, otherwise in
 * memory. Database model: apps/server/prisma/schema.prisma (from docs/specification.md, section 7).
 */
@Module({
  imports: [DatabaseModule, AuthModule, CovidModule, LeaderboardModule, MultiplayerModule],
  controllers: [HealthController, PathogensController, ScenariosController, AchievementsController, AdminController],
  // Achievements and the admin overview live here because they read the scenarios too
  // (and the games, exported by LeaderboardModule and MultiplayerModule).
  providers: [
    ScenariosService,
    scenarioStoreProvider,
    RegionsSync,
    AchievementsService,
    achievementStoreProvider,
    ActivityService,
    PathogensAdminService,
    pathogenStoreProvider,
    RegionsAdminService,
    regionStoreProvider,
  ],
})
export class AppModule {}

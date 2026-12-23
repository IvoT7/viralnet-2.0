import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { CovidModule } from './covid/covid.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { LeaderboardModule } from './leaderboard/leaderboard.module.js';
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
  imports: [DatabaseModule, AuthModule, CovidModule, LeaderboardModule],
  controllers: [HealthController, PathogensController, ScenariosController],
  providers: [ScenariosService, scenarioStoreProvider, RegionsSync],
})
export class AppModule {}

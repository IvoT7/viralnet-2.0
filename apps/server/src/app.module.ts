import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller.js';
import { PathogensController } from './pathogens/pathogens.controller.js';
import { ScenariosController } from './scenarios/scenarios.controller.js';
import { ScenariosService } from './scenarios/scenarios.service.js';

/**
 * Phase 0 API skeleton. Scenarios live in memory for now;
 * Phase 1 moves them to PostgreSQL (see docs/specification.md, section 7).
 */
@Module({
  controllers: [HealthController, PathogensController, ScenariosController],
  providers: [ScenariosService],
})
export class AppModule {}

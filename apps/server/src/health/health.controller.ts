import { Controller, Get } from '@nestjs/common';
import { ScenariosService } from '../scenarios/scenarios.service.js';

@Controller('health')
export class HealthController {
  private readonly startedAt = new Date();

  constructor(private readonly scenarios: ScenariosService) {}

  @Get()
  check() {
    return {
      status: 'ok',
      service: 'viralnet-api',
      version: '0.1.0',
      /** "postgres" when DATABASE_URL is set, otherwise "memory". */
      storage: this.scenarios.storage,
      startedAt: this.startedAt.toISOString(),
      uptimeSeconds: Math.round((Date.now() - this.startedAt.getTime()) / 1000),
    };
  }
}

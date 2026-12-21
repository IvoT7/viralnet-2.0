import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { clientIpSource } from '../client-ip.js';
import { ScenariosService } from '../scenarios/scenarios.service.js';

@Controller('health')
export class HealthController {
  private readonly startedAt = new Date();

  constructor(private readonly scenarios: ScenariosService) {}

  @Get()
  check(@Req() req: Request) {
    return {
      status: 'ok',
      service: 'viralnet-api',
      version: '0.1.0',
      /** "postgres" when DATABASE_URL is set, otherwise "memory". */
      storage: this.scenarios.storage,
      startedAt: this.startedAt.toISOString(),
      uptimeSeconds: Math.round((Date.now() - this.startedAt.getTime()) / 1000),
      /** "header" when CLIENT_IP_HEADER arrived (rate limits per visitor), otherwise "connection". */
      clientIpFrom: clientIpSource(req),
    };
  }
}

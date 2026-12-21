import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { PRISMA } from '../database/database.module.js';
import type { PrismaClient } from '../database/prisma.js';
import { syncRegions } from './regions.js';

/** On start, fills `regions` and `region_links` from the engine (only with a database). */
@Injectable()
export class RegionsSync implements OnApplicationBootstrap {
  private readonly logger = new Logger('Regions');

  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient | null) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.prisma) return;
    try {
      const { regions, links } = await syncRegions(this.prisma);
      this.logger.log(`Regions match the engine: ${regions} regions, ${links} travel links`);
    } catch (error) {
      // The API works without these rows; nothing reads them yet.
      this.logger.error(`Could not fill the regions: ${String(error)}`);
    }
  }
}

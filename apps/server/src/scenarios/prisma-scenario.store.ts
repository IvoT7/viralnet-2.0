import type { OnModuleDestroy } from '@nestjs/common';
import type { ScenarioConfig } from '@viralnet/engine';
import type { PrismaClient } from '../database/prisma.js';
import type { Prisma, Scenario } from '../generated/prisma/client.js';
import type { NewScenario, ScenarioStore, StoredScenario } from './scenario.store.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** PostgreSQL scenario store (table `scenarios`), Phase 1. */
export class PrismaScenarioStore implements ScenarioStore, OnModuleDestroy {
  readonly kind = 'postgres' as const;

  constructor(private readonly prisma: PrismaClient) {}

  async list(): Promise<StoredScenario[]> {
    const rows = await this.prisma.scenario.findMany({ orderBy: { createdAt: 'desc' } });
    return rows.map(toStored);
  }

  async find(idOrShareCode: string): Promise<StoredScenario | null> {
    // The id column is a UUID; asking it for a share code would be a database error.
    const row = UUID.test(idOrShareCode)
      ? await this.prisma.scenario.findUnique({ where: { id: idOrShareCode } })
      : await this.prisma.scenario.findUnique({ where: { shareCode: idOrShareCode } });
    return row ? toStored(row) : null;
  }

  async insert(data: NewScenario): Promise<StoredScenario> {
    const row = await this.prisma.scenario.create({
      data: {
        name: data.name,
        shareCode: data.shareCode,
        config: data.config as unknown as Prisma.InputJsonValue,
      },
    });
    return toStored(row);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.scenario.deleteMany({ where: { id } });
  }

  async onModuleDestroy(): Promise<void> {
    await this.prisma.$disconnect();
  }
}

function toStored(row: Scenario): StoredScenario {
  return {
    id: row.id,
    name: row.name,
    shareCode: row.shareCode,
    config: row.config as unknown as ScenarioConfig,
    createdAt: row.createdAt.toISOString(),
  };
}

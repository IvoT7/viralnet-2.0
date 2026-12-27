import type { OnModuleInit } from '@nestjs/common';
import { PATHOGENS, type ScenarioConfig } from '@viralnet/engine';
import type { PrismaClient } from '../database/prisma.js';
import type { Prisma, Scenario, SimulationRun } from '../generated/prisma/client.js';
import type { NewScenario, ScenarioStore, StoredRun, StoredScenario } from './scenario.store.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** PostgreSQL scenario store (table `scenarios`), Phase 1. */
export class PrismaScenarioStore implements ScenarioStore, OnModuleInit {
  readonly kind = 'postgres' as const;

  constructor(private readonly prisma: PrismaClient) {}

  /** Keeps the `pathogens` table equal to the engine presets, so scenarios can link to them. */
  async onModuleInit(): Promise<void> {
    await syncPathogens(this.prisma);
  }

  async list(): Promise<StoredScenario[]> {
    const rows = await this.prisma.scenario.findMany({ orderBy: { createdAt: 'desc' }, include: WITH_PATHOGEN });
    return rows.map(toStored);
  }

  async listByOwner(ownerId: string): Promise<StoredScenario[]> {
    if (!UUID.test(ownerId)) return [];
    const rows = await this.prisma.scenario.findMany({
      where: { userId: ownerId },
      orderBy: { createdAt: 'desc' },
      include: WITH_PATHOGEN,
    });
    return rows.map(toStored);
  }

  async find(idOrShareCode: string): Promise<StoredScenario | null> {
    // The id column is a UUID; asking it for a share code would be a database error.
    const row = UUID.test(idOrShareCode)
      ? await this.prisma.scenario.findUnique({ where: { id: idOrShareCode }, include: WITH_PATHOGEN })
      : await this.prisma.scenario.findUnique({ where: { shareCode: idOrShareCode }, include: WITH_PATHOGEN });
    return row ? toStored(row) : null;
  }

  async insert(data: NewScenario): Promise<StoredScenario> {
    const row = await this.prisma.scenario.create({
      data: {
        name: data.name,
        shareCode: data.shareCode,
        config: data.config as unknown as Prisma.InputJsonValue,
        // Links to the pathogens row (foreign key), seeded from the engine presets.
        ...(data.pathogen ? { pathogen: { connect: { slug: data.pathogen } } } : {}),
        ...(data.ownerId ? { user: { connect: { id: data.ownerId } } } : {}),
      },
      include: WITH_PATHOGEN,
    });
    return toStored(row);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.scenario.deleteMany({ where: { id } });
  }

  async insertRun(scenarioId: string, runs: number, results: unknown): Promise<StoredRun> {
    const row = await this.prisma.simulationRun.create({
      data: { scenarioId, runs, results: results as Prisma.InputJsonValue },
    });
    return toStoredRun(row);
  }

  async listRuns(scenarioId: string): Promise<StoredRun[]> {
    const rows = await this.prisma.simulationRun.findMany({ where: { scenarioId }, orderBy: { createdAt: 'desc' } });
    return rows.map(toStoredRun);
  }
}

const WITH_PATHOGEN = { pathogen: { select: { slug: true } } } as const;

type ScenarioRow = Scenario & { pathogen: { slug: string } | null };

/** Upserts every engine preset into `pathogens` (by slug). Safe to run on every start. */
export async function syncPathogens(prisma: PrismaClient): Promise<void> {
  for (const p of PATHOGENS) {
    const data = {
      name: p.name.en,
      beta: p.r0 / p.infectiousDays,
      incubationDays: p.incubationDays,
      infectiousDays: p.infectiousDays,
      mortalityRate: p.ifr,
    };
    await prisma.pathogen.upsert({ where: { slug: p.id }, create: { slug: p.id, ...data }, update: data });
  }
}

function toStoredRun(row: SimulationRun): StoredRun {
  return {
    id: row.id,
    scenarioId: row.scenarioId,
    runs: row.runs,
    results: row.results,
    createdAt: row.createdAt.toISOString(),
  };
}

function toStored(row: ScenarioRow): StoredScenario {
  return {
    id: row.id,
    name: row.name,
    shareCode: row.shareCode,
    pathogen: row.pathogen?.slug ?? null,
    ownerId: row.userId,
    config: row.config as unknown as ScenarioConfig,
    createdAt: row.createdAt.toISOString(),
  };
}

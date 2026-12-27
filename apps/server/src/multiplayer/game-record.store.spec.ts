import { randomUUID } from 'node:crypto';
import { describeGameRecordStore } from '../../test/game-record-store.contract.js';
import { createPrismaClient } from '../database/prisma.js';
import { InMemoryUserStore } from '../users/user.store.js';
import { createGameRecordStore } from './game-record-store.provider.js';
import { InMemoryGameRecordStore } from './game-record.store.js';
import { audienceDayMs, versusDayMs } from './multiplayer.module.js';

const names = new Map<string, string>();
describeGameRecordStore(
  'In-memory',
  () => new InMemoryGameRecordStore(async (id) => names.get(id) ?? ''),
  async (displayName) => {
    const id = randomUUID();
    names.set(id, displayName);
    return id;
  },
);

describe('multiplayer settings', () => {
  it('uses PostgreSQL when there is a database and memory otherwise', async () => {
    expect(createGameRecordStore(null, new InMemoryUserStore()).kind).toBe('memory');
    const prisma = createPrismaClient('postgresql://user:pass@localhost:5433/db');
    expect(createGameRecordStore(prisma, new InMemoryUserStore()).kind).toBe('postgres');
    await prisma.$disconnect();
  });

  it('reads the day length from VERSUS_DAY_MS', () => {
    expect(versusDayMs({})).toBe(700);
    expect(versusDayMs({ VERSUS_DAY_MS: '5' })).toBe(5);
    expect(versusDayMs({ VERSUS_DAY_MS: 'fast' })).toBe(700);
    expect(audienceDayMs({})).toBe(1000);
    expect(audienceDayMs({ AUDIENCE_DAY_MS: '20' })).toBe(20);
  });
});

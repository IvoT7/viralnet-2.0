import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PATHOGEN_STORE, type PathogenInput, type PathogenRow, type PathogenStore } from './pathogen.store.js';

/**
 * Adding, editing and deleting pathogens (FR-16). The engine's presets are listed but can't be
 * changed: the API writes them again on every start, and the game and the Lab use them.
 */
@Injectable()
export class PathogensAdminService {
  constructor(@Inject(PATHOGEN_STORE) private readonly store: PathogenStore) {}

  list(): Promise<PathogenRow[]> {
    return this.store.list();
  }

  async create(body: unknown): Promise<PathogenRow> {
    const data = parsePathogen(body);
    await this.checkName(data.name);
    return this.store.create(`custom-${randomUUID().slice(0, 8)}`, data);
  }

  async update(id: number, body: unknown): Promise<PathogenRow> {
    await this.editable(id);
    const data = parsePathogen(body);
    await this.checkName(data.name, id);
    return this.store.update(id, data);
  }

  async remove(id: number): Promise<void> {
    await this.editable(id);
    await this.store.delete(id);
  }

  private async editable(id: number): Promise<PathogenRow> {
    const row = Number.isInteger(id) ? await this.store.find(id) : null;
    if (!row) throw new NotFoundException('There is no such disease');
    if (row.preset) throw new BadRequestException('Engine presets can’t be changed; add a new disease instead');
    return row;
  }

  private async checkName(name: string, ownId?: number): Promise<void> {
    const taken = (await this.store.list()).some((p) => p.id !== ownId && p.name.toLowerCase() === name.toLowerCase());
    if (taken) throw new ConflictException('A disease with this name already exists');
  }
}

function inRange(value: unknown, field: string, min: number, max: number): number {
  const n = typeof value === 'number' ? value : NaN;
  if (!Number.isFinite(n) || n < min || n > max) throw new BadRequestException(`${field} must be a number from ${min} to ${max}`);
  return n;
}

export function parsePathogen(body: unknown): PathogenInput {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const name = typeof b['name'] === 'string' ? b['name'].trim() : '';
  if (name.length < 2 || name.length > 60) throw new BadRequestException('name must be 2 to 60 characters');
  return {
    name,
    beta: inRange(b['beta'], 'beta', 0.01, 10),
    incubationDays: inRange(b['incubationDays'], 'incubationDays', 0.5, 60),
    infectiousDays: inRange(b['infectiousDays'], 'infectiousDays', 1, 60),
    mortalityRate: inRange(b['mortalityRate'], 'mortalityRate', 0, 1),
  };
}

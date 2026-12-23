import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { REGION_STORE, type RegionInput, type RegionRow, type RegionStore } from './region.store.js';

/**
 * Adding, editing and deleting regions (FR-16). The 20 cities from the engine are listed but
 * can't be changed: the API writes them again on every start, and the Command Center map uses them.
 */
@Injectable()
export class RegionsAdminService {
  constructor(@Inject(REGION_STORE) private readonly store: RegionStore) {}

  list(): Promise<RegionRow[]> {
    return this.store.list();
  }

  async create(body: unknown): Promise<RegionRow> {
    const data = parseRegion(body);
    await this.checkName(data.name);
    return this.store.create(data);
  }

  async update(id: number, body: unknown): Promise<RegionRow> {
    await this.editable(id);
    const data = parseRegion(body);
    await this.checkName(data.name, id);
    return this.store.update(id, data);
  }

  async remove(id: number): Promise<void> {
    await this.editable(id);
    await this.store.delete(id);
  }

  private async editable(id: number): Promise<RegionRow> {
    const row = Number.isInteger(id) ? await this.store.find(id) : null;
    if (!row) throw new NotFoundException('There is no such region');
    if (row.slug !== null) throw new BadRequestException('The engine’s cities can’t be changed; add a new region instead');
    return row;
  }

  private async checkName(name: string, ownId?: number): Promise<void> {
    const taken = (await this.store.list()).some((r) => r.id !== ownId && r.name.toLowerCase() === name.toLowerCase());
    if (taken) throw new ConflictException('A region with this name already exists');
  }
}

function wholeNumber(value: unknown, field: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new BadRequestException(`${field} must be a whole number from ${min} to ${max}`);
  }
  return value;
}

export function parseRegion(body: unknown): RegionInput {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
  const name = typeof b['name'] === 'string' ? b['name'].trim() : '';
  if (name.length < 2 || name.length > 60) throw new BadRequestException('name must be 2 to 60 characters');
  const population = wholeNumber(b['population'], 'population', 100, 5_000_000);
  const hospitalBeds = wholeNumber(b['hospitalBeds'], 'hospitalBeds', 0, 100_000);
  return { name, population, hospitalBeds };
}

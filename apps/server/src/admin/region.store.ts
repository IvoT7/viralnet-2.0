import { regionRows } from '../regions/regions.js';

/** A row of table `regions`, as the admin page sees it (FR-16). */
export interface RegionRow {
  id: number;
  /** Engine city id for the 20 cities filled from the engine; null for regions an admin added. */
  slug: string | null;
  name: string;
  population: number;
  hospitalBeds: number;
}

export type RegionInput = Pick<RegionRow, 'name' | 'population' | 'hospitalBeds'>;

/** Regions for the admin page: PostgreSQL (`regions`) or memory. */
export interface RegionStore {
  readonly kind: 'postgres' | 'memory';
  /** Engine cities first, then the ones admins added. */
  list(): Promise<RegionRow[]>;
  find(id: number): Promise<RegionRow | null>;
  create(data: RegionInput): Promise<RegionRow>;
  update(id: number, data: RegionInput): Promise<RegionRow>;
  delete(id: number): Promise<void>;
}

export const REGION_STORE = Symbol('REGION_STORE');

export class InMemoryRegionStore implements RegionStore {
  readonly kind = 'memory' as const;
  private nextId = 1;
  /** Starts with the engine's cities, like the database after `syncRegions`. */
  private readonly rows: RegionRow[] = regionRows().map((row) => ({ id: this.nextId++, ...row }));

  async list(): Promise<RegionRow[]> {
    return this.rows.map((r) => ({ ...r }));
  }

  async find(id: number): Promise<RegionRow | null> {
    const row = this.rows.find((r) => r.id === id);
    return row ? { ...row } : null;
  }

  async create(data: RegionInput): Promise<RegionRow> {
    if (this.rows.some((r) => r.name === data.name)) throw new Error('Unique constraint');
    const row: RegionRow = { id: this.nextId++, slug: null, ...data };
    this.rows.push(row);
    return { ...row };
  }

  async update(id: number, data: RegionInput): Promise<RegionRow> {
    const row = this.rows.find((r) => r.id === id);
    if (!row) throw new Error('Not found');
    Object.assign(row, data);
    return { ...row };
  }

  async delete(id: number): Promise<void> {
    const index = this.rows.findIndex((r) => r.id === id);
    if (index >= 0) this.rows.splice(index, 1);
  }
}

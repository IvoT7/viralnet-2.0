import { type Pathogen, PATHOGENS } from '@viralnet/engine';

/** A row of table `pathogens`, as the admin page sees it (FR-16). */
export interface PathogenRow {
  id: number;
  slug: string;
  name: string;
  /** Transmission rate per day (β). */
  beta: number;
  incubationDays: number;
  /** Days a person stays infectious; R₀ = β × this. */
  infectiousDays: number;
  /** Share of infected people who die (IFR), 0–1. */
  mortalityRate: number;
  /** True for the engine's presets: they are reset on every start, so they can't be changed here. */
  preset: boolean;
}

export type PathogenInput = Pick<PathogenRow, 'name' | 'beta' | 'incubationDays' | 'infectiousDays' | 'mortalityRate'>;

/** Pathogens for the admin page: PostgreSQL (`pathogens`) or memory, like the other stores. */
export interface PathogenStore {
  readonly kind: 'postgres' | 'memory';
  /** Presets first, then the ones admins added, oldest first. */
  list(): Promise<PathogenRow[]>;
  find(id: number): Promise<PathogenRow | null>;
  create(slug: string, data: PathogenInput): Promise<PathogenRow>;
  update(id: number, data: PathogenInput): Promise<PathogenRow>;
  delete(id: number): Promise<void>;
}

export const PATHOGEN_STORE = Symbol('PATHOGEN_STORE');

export const PRESET_SLUGS = new Set(PATHOGENS.map((p) => p.id));

/** The engine presets as rows, the same numbers `syncPathogens` writes into the database. */
export function presetRows(): Omit<PathogenRow, 'id'>[] {
  return PATHOGENS.map((p) => ({
    slug: p.id,
    name: p.name.en,
    beta: p.r0 / p.infectiousDays,
    incubationDays: p.incubationDays,
    infectiousDays: p.infectiousDays,
    mortalityRate: p.ifr,
    preset: true,
  }));
}

/**
 * Every disease the games can use, in the engine's format: the presets as they are in the engine
 * (with a name in both languages), then the ones admins added.
 */
export async function playablePathogens(store: PathogenStore): Promise<Pathogen[]> {
  const added = (await store.list()).filter((row) => !row.preset);
  return [
    ...PATHOGENS,
    ...added.map((row) => ({
      id: row.slug,
      name: { mk: row.name, en: row.name },
      // Admins don't write one.
      description: { mk: '', en: '' },
      r0: row.beta * row.infectiousDays,
      incubationDays: row.incubationDays,
      infectiousDays: row.infectiousDays,
      ifr: row.mortalityRate,
    })),
  ];
}

export class InMemoryPathogenStore implements PathogenStore {
  readonly kind = 'memory' as const;
  private nextId = 1;
  private readonly rows: PathogenRow[] = presetRows().map((row) => ({ id: this.nextId++, ...row }));

  async list(): Promise<PathogenRow[]> {
    return this.rows.map((r) => ({ ...r }));
  }

  async find(id: number): Promise<PathogenRow | null> {
    const row = this.rows.find((r) => r.id === id);
    return row ? { ...row } : null;
  }

  async create(slug: string, data: PathogenInput): Promise<PathogenRow> {
    if (this.rows.some((r) => r.slug === slug || r.name === data.name)) throw new Error('Unique constraint');
    const row: PathogenRow = { id: this.nextId++, slug, ...data, preset: false };
    this.rows.push(row);
    return { ...row };
  }

  async update(id: number, data: PathogenInput): Promise<PathogenRow> {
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

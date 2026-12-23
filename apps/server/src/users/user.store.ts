import { randomUUID } from 'node:crypto';

export type Role = 'user' | 'admin';

export interface StoredUser {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  role: Role;
  createdAt: string;
}

/** What the API ever sends about a user: never the password hash. */
export type PublicUser = Omit<StoredUser, 'passwordHash'>;

export interface NewUser {
  email: string;
  displayName: string;
  passwordHash: string;
  role: Role;
}

/** Where accounts are kept: PostgreSQL (`users` table) or memory, like ScenarioStore. */
export interface UserStore {
  readonly kind: 'postgres' | 'memory';
  /** `email` is already lower-case. */
  findByEmail(email: string): Promise<StoredUser | null>;
  findById(id: string): Promise<StoredUser | null>;
  insert(data: NewUser): Promise<StoredUser>;
  /** Newest first. */
  list(): Promise<StoredUser[]>;
  /** Changes a user's role (FR-17); null when there is no such user. */
  setRole(id: string, role: Role): Promise<StoredUser | null>;
}

export const USER_STORE = Symbol('USER_STORE');

export function toPublicUser({ passwordHash: _hash, ...user }: StoredUser): PublicUser {
  return user;
}

export class InMemoryUserStore implements UserStore {
  readonly kind = 'memory' as const;
  private readonly users = new Map<string, StoredUser>();

  async findByEmail(email: string): Promise<StoredUser | null> {
    return [...this.users.values()].find((u) => u.email === email) ?? null;
  }

  async findById(id: string): Promise<StoredUser | null> {
    return this.users.get(id) ?? null;
  }

  async insert(data: NewUser): Promise<StoredUser> {
    if (await this.findByEmail(data.email)) throw new Error('Unique constraint: email');
    const user: StoredUser = { id: randomUUID(), ...data, createdAt: new Date().toISOString() };
    this.users.set(user.id, user);
    return user;
  }

  async list(): Promise<StoredUser[]> {
    return [...this.users.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async setRole(id: string, role: Role): Promise<StoredUser | null> {
    const user = this.users.get(id);
    if (!user) return null;
    user.role = role;
    return user;
  }
}

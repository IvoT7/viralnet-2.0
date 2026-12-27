import type { PrismaClient } from '../database/prisma.js';
import type { Prisma, User } from '../generated/prisma/client.js';
import type { NewUser, Role, StoredUser, UserStore } from './user.store.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** PostgreSQL user store (table `users`). */
export class PrismaUserStore implements UserStore {
  readonly kind = 'postgres' as const;

  constructor(private readonly prisma: PrismaClient) {}

  async findByEmail(email: string): Promise<StoredUser | null> {
    const row = await this.prisma.user.findUnique({ where: { email } });
    return row ? toStored(row) : null;
  }

  async findById(id: string): Promise<StoredUser | null> {
    if (!UUID.test(id)) return null;
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? toStored(row) : null;
  }

  async insert(data: NewUser): Promise<StoredUser> {
    return toStored(await this.prisma.user.create({ data }));
  }

  async list(): Promise<StoredUser[]> {
    const rows = await this.prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
    return rows.map(toStored);
  }

  setRole(id: string, role: Role): Promise<StoredUser | null> {
    return this.update(id, { role });
  }

  rename(id: string, displayName: string): Promise<StoredUser | null> {
    return this.update(id, { displayName });
  }

  setPassword(id: string, passwordHash: string): Promise<StoredUser | null> {
    return this.update(id, { passwordHash, tokenVersion: { increment: 1 } });
  }

  async delete(id: string): Promise<void> {
    if (UUID.test(id)) await this.prisma.user.deleteMany({ where: { id } });
  }

  private async update(id: string, data: Prisma.UserUpdateManyMutationInput): Promise<StoredUser | null> {
    if (!UUID.test(id)) return null;
    const { count } = await this.prisma.user.updateMany({ where: { id }, data });
    return count ? this.findById(id) : null;
  }
}

function toStored(row: User): StoredUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    passwordHash: row.passwordHash,
    role: row.role,
    tokenVersion: row.tokenVersion,
    createdAt: row.createdAt.toISOString(),
  };
}

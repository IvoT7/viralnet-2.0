import { Global, Inject, Injectable, Logger, Module, type OnModuleDestroy } from '@nestjs/common';
import { createPrismaClient, type PrismaClient } from './prisma.js';

/** Injection token: the shared PrismaClient, or null when DATABASE_URL is not set (in-memory mode). */
export const PRISMA = Symbol('PRISMA');

@Injectable()
class PrismaShutdown implements OnModuleDestroy {
  constructor(@Inject(PRISMA) private readonly prisma: PrismaClient | null) {}

  async onModuleDestroy(): Promise<void> {
    await this.prisma?.$disconnect();
  }
}

/**
 * One database connection pool for the whole API. Every store (scenarios, users, …) injects
 * PRISMA and falls back to its in-memory version when it is null.
 */
@Global()
@Module({
  providers: [
    {
      provide: PRISMA,
      useFactory: (): PrismaClient | null => {
        const url = process.env['DATABASE_URL'];
        if (url) return createPrismaClient(url);
        Logger.warn('DATABASE_URL is not set: data is kept in memory and lost on restart.', 'Database');
        return null;
      },
    },
    PrismaShutdown,
  ],
  exports: [PRISMA],
})
export class DatabaseModule {}

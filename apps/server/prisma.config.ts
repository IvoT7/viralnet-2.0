import { defineConfig } from 'prisma/config';

// Prisma 7 does not read .env by itself. Node's built-in loader does it without the dotenv package.
try {
  process.loadEnvFile();
} catch {
  // No .env file (CI, Netlify, a hosted server): use the real environment.
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // `prisma generate` needs no database, so a missing URL must not break CI or the web build.
    // The fallback is ViralNet's Docker database on port 5433, never 5432 (see docker-compose.yml).
    url: process.env['DATABASE_URL'] ?? 'postgresql://viralnet:viralnet@localhost:5433/viralnet',
  },
});

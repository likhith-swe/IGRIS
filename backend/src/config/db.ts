import { PrismaClient } from '@prisma/client';
import { mockPrisma } from './mockDb';
import { env } from './env';

/**
 * Database Client.
 * Fails loudly when PostgreSQL is unreachable instead of silently falling back
 * to an in-memory mock. Mock mode is strictly opt-in via USE_MOCK_DB=true.
 */
const realPrisma = new PrismaClient({
  datasources: {
    db: {
      url: env.DATABASE_URL,
    },
  },
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

if (env.USE_MOCK_DB) {
  console.warn('[DB] Running with explicit USE_MOCK_DB=true in-memory store (non-persistent).');
}

const prisma: PrismaClient = env.USE_MOCK_DB
  ? (mockPrisma as unknown as PrismaClient)
  : realPrisma;

export default prisma;
export { prisma };

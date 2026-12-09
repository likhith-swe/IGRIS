import type { PrismaClient as PrismaClientType } from '@prisma/client';
import { mockPrisma } from './mockDb';
import { env } from './env';

/**
 * Database Client.
 * Fails loudly when PostgreSQL is unreachable instead of silently falling back
 * to an in-memory mock. Mock mode is strictly opt-in via USE_MOCK_DB=true.
 */
let prismaClient: PrismaClientType;

if (env.USE_MOCK_DB) {
  console.warn('[DB] Running with explicit USE_MOCK_DB=true in-memory store (non-persistent).');
  prismaClient = mockPrisma as unknown as PrismaClientType;
} else {
  // Lazy-load generated PrismaClient only when real PostgreSQL mode is active so
  // serverless deployments using USE_MOCK_DB=true do not require a generated client.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PrismaClient } = require('@prisma/client') as { PrismaClient: typeof PrismaClientType };
  prismaClient = new PrismaClient({
    datasources: {
      db: {
        url: env.DATABASE_URL,
      },
    },
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });
}

export default prismaClient;
export { prismaClient as prisma };

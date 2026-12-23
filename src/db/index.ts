import { serverErrorDiagnostic } from '../lib/operationalDiagnostics.ts';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const isSqlConfigured = (): boolean =>
  Boolean(process.env.SQL_HOST && process.env.SQL_DB_NAME && process.env.SQL_USER);

export const createPool = () => {
  if (!isSqlConfigured()) {
    throw new Error('PostgreSQL environment variables are not configured');
  }
  if (!global._postgresPool) {
    const useSsl =
      process.env.SQL_SSL === 'true' ||
      (process.env.NODE_ENV === 'production' && process.env.SQL_SSL !== 'false');
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: 30000,
      ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {}),
    });

    global._postgresPool.on('error', (err) => {
      console.error(JSON.stringify(serverErrorDiagnostic('db/pool', 500, err)));
    });
  }
  return global._postgresPool;
};

export async function closeSqlPool(): Promise<void> {
  if (global._postgresPool) {
    const pool = global._postgresPool;
    global._postgresPool = undefined;
    await pool.end();
  }
}

export const getSqlDb = () => drizzle(createPool(), { schema });

function createDbMock(): ReturnType<typeof drizzle<typeof schema>> {
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d?: { data?: unknown }) => d?.data ?? {},
    update: async (d?: { data?: unknown }) => d?.data ?? {},
    delete: async () => ({}),
  };
  return new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
    get: (_, prop) =>
      prop === 'query' ? new Proxy({}, { get: () => noOp }) : async () => [],
  });
}

let db: ReturnType<typeof drizzle<typeof schema>>;
try {
  db = isSqlConfigured() ? drizzle(createPool(), { schema }) : createDbMock();
} catch {
  console.warn('[AI Studio] Database not connected — using mock');
  db = createDbMock();
}

export { db };

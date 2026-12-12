import {drizzle} from 'drizzle-orm/node-postgres';
import {Pool} from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function hasDatabaseConfig(): boolean {
  const databaseUrl = process.env['DATABASE_URL']?.trim();
  const hasRealUrl = Boolean(
    databaseUrl &&
      !databaseUrl.includes('USER:PASSWORD@HOST') &&
      !databaseUrl.startsWith('MY_'),
  );
  const hasSqlHost = Boolean(process.env['SQL_HOST']?.trim());
  return hasRealUrl || hasSqlHost;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = process.env['DATABASE_URL'];
    const useConnectionString = Boolean(databaseUrl && !process.env['SQL_HOST']);

    try {
      global._postgresPool = new Pool(
        useConnectionString
          ? {
              connectionString: databaseUrl,
              ssl: process.env['PGSSLMODE'] === 'disable' ? false : {rejectUnauthorized: false},
              max: 10,
              connectionTimeoutMillis: 3000,
            }
          : {
              host: process.env['SQL_HOST'],
              user: process.env['SQL_USER'],
              password: process.env['SQL_PASSWORD'],
              database: process.env['SQL_DB_NAME'],
              max: 10,
              connectionTimeoutMillis: 3000,
            },
      );

      global._postgresPool.on('error', (err) => {
        console.error('Unexpected error on idle SQL pool client:', err);
      });
    } catch (err) {
      console.warn('[AI Studio] Database pool initialization skipped — using in-memory mock:', err);
      global._postgresPool = {
        query: async () => ({rows: []}),
        connect: async () => ({query: async () => ({rows: []}), release: () => {}}),
        on: () => {},
      } as unknown as Pool;
    }
  }
  return global._postgresPool;
};

export const pool = createPool();
export const db = drizzle(pool, {schema});

let dbAvailabilityPromise: Promise<boolean> | null = null;

export async function isDatabaseAvailable(): Promise<boolean> {
  if (!hasDatabaseConfig()) {
    return false;
  }
  if (!dbAvailabilityPromise) {
    dbAvailabilityPromise = pool
      .query('SELECT 1')
      .then(() => true)
      .catch((err) => {
        console.warn('[AI Studio] PostgreSQL unreachable — using in-memory store:', (err as Error)?.message ?? err);
        return false;
      });
  }
  return dbAvailabilityPromise;
}

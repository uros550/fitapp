import knex from 'knex';
import { knexConfig } from './knex-config';

//the pool connects lazily, so the server starts even if the database is down.
export const db = knex(knexConfig);

//used by the health check. Never throws, and logs only the reason (no credentials).
export async function isDatabaseAvailable(): Promise<boolean> {
  try {
    await db.raw('select 1');
    return true;
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'unknown error';
    console.error(`Database check failed: ${reason}`);
    return false;
  }
}

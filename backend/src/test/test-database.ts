import knex, { type Knex } from 'knex';
import { parseConfig } from '../config/config';

// Connects with the settings from the environment (loaded from .env.test by the setup file).
export function createTestDb(): Knex {
  const config = parseConfig(process.env);
  return knex({
    client: 'pg',
    connection: {
      host: config.DB_HOST,
      port: config.DB_PORT,
      user: config.DB_USER,
      password: config.DB_PASSWORD,
      database: config.DB_NAME,
    },
    pool: { min: 0, max: 5 },
  });
}

// Empties the tables between tests. Asks the database itself which database it is,
// and refuses to delete anything anywhere but in fitapp_test.
export async function resetDatabase(db: Knex): Promise<void> {
  const result = await db.raw('select current_database() as name');
  if (result.rows[0].name !== 'fitapp_test') {
    throw new Error('Refusing to reset a database that is not "fitapp_test".');
  }
  await db.raw('TRUNCATE TABLE sessions, users RESTART IDENTITY CASCADE');
}

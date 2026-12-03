import path from 'node:path';
import readline from 'node:readline/promises';
import knex, { type Knex } from 'knex';
import { config } from '../config/env';
import { knexConfig } from './knex-config';
import { describeTarget, requiresConfirmation, type MigrationTarget } from './migration-guard';

type Command = 'latest' | 'status' | 'rollback';

const migrationsDirectory = path.resolve(__dirname, '../../migrations');

function parseCommand(arg: string | undefined): Command {
  if (arg === 'latest' || arg === 'status' || arg === 'rollback') {
    return arg;
  }
  throw new Error('Usage: migrate.ts <latest|status|rollback>');
}

//the person must type the exact database name, so a reflex "y" can never confirm a wrong target.
async function confirmTarget(database: string): Promise<boolean> {
  if (!process.stdin.isTTY) {
    return false; //no interactive terminal: refuse instead of guessing
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`Type the database name "${database}" to continue: `);
    return answer.trim() === database;
  } finally {
    rl.close();
  }
}

//Knex types the result of migrate.list() loosely, so the item shape is checked here at runtime.
function migrationName(item: unknown): string {
  if (typeof item === 'string') {
    return item;
  }
  if (
    typeof item === 'object' &&
    item !== null &&
    'file' in item &&
    typeof item.file === 'string'
  ) {
    return item.file;
  }
  return JSON.stringify(item);
}

function formatMigrations(items: unknown[]): string {
  return items.length === 0 ? 'none' : items.map(migrationName).join(', ');
}

async function run(command: Command, db: Knex): Promise<void> {
  if (command === 'latest') {
    const [batch, applied] = await db.migrate.latest();
    console.log(
      applied.length === 0
        ? 'Already up to date.'
        : `Batch ${batch} applied: ${applied.join(', ')}`,
    );
    return;
  }
  if (command === 'rollback') {
    //only the last batch is reverted. Down migrations are not a substitute for backups.
    const [batch, reverted] = await db.migrate.rollback();
    console.log(
      reverted.length === 0
        ? 'Nothing to roll back.'
        : `Batch ${batch} rolled back: ${reverted.join(', ')}`,
    );
    return;
  }
  const [completed, pending]: [unknown[], unknown[]] = await db.migrate.list();
  console.log(`Completed: ${formatMigrations(completed)}`);
  console.log(`Pending: ${formatMigrations(pending)}`);
}

async function main(): Promise<void> {
  const command = parseCommand(process.argv[2]);

  const target: MigrationTarget = {
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.DB_USER,
    database: config.DB_NAME,
  };
  console.log(`Migration target: ${describeTarget(target)}`);

  //checked before any connection is opened, even for "status" (Knex may create its tracking tables).
  if (requiresConfirmation(target) && !(await confirmTarget(target.database))) {
    throw new Error('Cancelled: the target database was not confirmed.');
  }

  const db = knex({
    ...knexConfig,
    migrations: { directory: migrationsDirectory, extension: 'ts', loadExtensions: ['.ts'] },
  });
  try {
    await run(command, db);
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

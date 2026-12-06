import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('users', (table) => {
    table.increments('id');
    table.text('username').notNullable();
    table.text('password_hash').notNullable();
    table.text('role').notNullable().defaultTo('user');
    table.text('status').notNullable().defaultTo('pending');
    table.integer('failed_login_count').notNullable().defaultTo(0);
    table.timestamp('locked_until', { useTz: true });
    table.timestamp('created_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
    // The application sets updated_at on every update; there is no database trigger.
    table.timestamp('updated_at', { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  // Same rule as the Zod schema: ASCII letters, digits and underscore, 3-30 characters.
  await knex.raw(
    `ALTER TABLE users ADD CONSTRAINT users_username_format CHECK (username ~ '^[A-Za-z0-9_]{3,30}$')`,
  );
  await knex.raw(
    `ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'admin'))`,
  );
  await knex.raw(
    `ALTER TABLE users ADD CONSTRAINT users_status_check CHECK (status IN ('pending', 'approved', 'rejected', 'deactivated'))`,
  );
  await knex.raw(
    `ALTER TABLE users ADD CONSTRAINT users_failed_login_count_check CHECK (failed_login_count >= 0)`,
  );

  // Usernames are unique ignoring case ("Uros" and "uros" are the same account).
  await knex.raw('CREATE UNIQUE INDEX users_username_lower_key ON users (lower(username))');
  // At most one row can have the role "admin".
  await knex.raw(`CREATE UNIQUE INDEX users_single_admin_key ON users (role) WHERE role = 'admin'`);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('users');
}

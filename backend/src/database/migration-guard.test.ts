import { describe, expect, it } from 'vitest';
import { describeTarget, requiresConfirmation, type MigrationTarget } from './migration-guard';

const local = (database: string): MigrationTarget => ({
  host: '127.0.0.1',
  port: 5432,
  user: 'some_user',
  database,
});

describe('requiresConfirmation', () => {
  it('lets the local development database run without confirmation', () => {
    expect(requiresConfirmation(local('fitapp_dev'))).toBe(false);
  });

  it('lets the local test database run without confirmation', () => {
    expect(requiresConfirmation(local('fitapp_test'))).toBe(false);
  });

  it('requires confirmation for an unknown database even on localhost', () => {
    expect(requiresConfirmation(local('fitapp'))).toBe(true);
  });

  it('requires confirmation for a remote host even with a known database name', () => {
    const remote = { ...local('fitapp_dev'), host: 'example-host.aivencloud.com' };
    expect(requiresConfirmation(remote)).toBe(true);
  });
});

describe('describeTarget', () => {
  it('prints user, host, port and database in one line', () => {
    expect(describeTarget(local('fitapp_dev'))).toBe('some_user@127.0.0.1:5432/fitapp_dev');
  });
});

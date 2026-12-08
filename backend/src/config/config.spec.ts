import { describe, expect, it } from 'vitest';
import { parseConfig } from './config';

const localEnv = {
  DB_HOST: '127.0.0.1',
  DB_PORT: '5432',
  DB_USER: 'fitapp_dev',
  DB_PASSWORD: 'not-a-real-password',
  DB_NAME: 'fitapp_dev',
  APP_ORIGIN: 'http://localhost:4200',
  COOKIE_SECURE: 'false',
};

// Returns the error message for an invalid configuration (empty if it was valid).
function errorMessage(env: NodeJS.ProcessEnv): string {
  try {
    parseConfig(env);
  } catch (error) {
    return error instanceof Error ? error.message : '';
  }
  return '';
}

describe('parseConfig', () => {
  it('accepts a local configuration and applies the defaults', () => {
    const config = parseConfig(localEnv);

    expect(config).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3000,
      HOST: '127.0.0.1',
      DB_PORT: 5432,
      DB_SSL: 'disable',
      APP_ORIGIN: 'http://localhost:4200',
      COOKIE_SECURE: false,
      TRUST_PROXY: 0,
      BCRYPT_COST: 12,
    });
  });

  it('names every missing required variable', () => {
    const message = errorMessage({});

    for (const name of [
      'DB_HOST',
      'DB_PORT',
      'DB_USER',
      'DB_PASSWORD',
      'DB_NAME',
      'APP_ORIGIN',
      'COOKIE_SECURE',
    ]) {
      expect(message).toContain(name);
    }
  });

  it('rejects an invalid port', () => {
    expect(errorMessage({ ...localEnv, DB_PORT: 'abc' })).toContain('DB_PORT');
  });

  it('requires a CA file when the certificate must be verified', () => {
    expect(errorMessage({ ...localEnv, DB_SSL: 'verify' })).toContain('DB_CA_FILE');
  });

  it('accepts verify mode together with a CA file', () => {
    const config = parseConfig({ ...localEnv, DB_SSL: 'verify', DB_CA_FILE: 'ca.pem' });

    expect(config.DB_SSL).toBe('verify');
    expect(config.DB_CA_FILE).toBe('ca.pem');
  });

  it('rejects an encrypted mode that does not verify the certificate', () => {
    expect(errorMessage({ ...localEnv, DB_SSL: 'require' })).toContain('DB_SSL');
  });

  it('never prints the values it was given', () => {
    const message = errorMessage({
      ...localEnv,
      DB_PASSWORD: 'super-secret-value',
      DB_PORT: 'not-a-number',
    });

    expect(message).toContain('DB_PORT');
    expect(message).not.toContain('super-secret-value');
    expect(message).not.toContain('not-a-number');
  });

  it('adds the note about where the configuration was read from', () => {
    let message = '';
    try {
      parseConfig({}, '.env file NOT found at somewhere');
    } catch (error) {
      message = error instanceof Error ? error.message : '';
    }

    expect(message).toContain('.env file NOT found at somewhere');
  });

  describe('APP_ORIGIN', () => {
    it('accepts a production origin', () => {
      const config = parseConfig({ ...localEnv, APP_ORIGIN: 'https://fitapp-32pz.onrender.com' });

      expect(config.APP_ORIGIN).toBe('https://fitapp-32pz.onrender.com');
    });

    it.each(['https://example.com/', 'https://example.com/app', 'localhost:4200', ''])(
      'rejects "%s" because it is not a plain origin',
      (value) => {
        expect(errorMessage({ ...localEnv, APP_ORIGIN: value })).toContain('APP_ORIGIN');
      },
    );
  });

  describe('COOKIE_SECURE', () => {
    it('turns the text "true" into a boolean', () => {
      expect(parseConfig({ ...localEnv, COOKIE_SECURE: 'true' }).COOKIE_SECURE).toBe(true);
    });

    it.each(['yes', '1', 'TRUE', ''])('rejects "%s"', (value) => {
      expect(errorMessage({ ...localEnv, COOKIE_SECURE: value })).toContain('COOKIE_SECURE');
    });
  });

  describe('TRUST_PROXY', () => {
    it('accepts a number of proxies', () => {
      expect(parseConfig({ ...localEnv, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
    });

    it.each(['-1', 'abc', '6'])('rejects "%s"', (value) => {
      expect(errorMessage({ ...localEnv, TRUST_PROXY: value })).toContain('TRUST_PROXY');
    });
  });

  describe('BCRYPT_COST', () => {
    it.each(['10', '14'])('accepts the boundary value %s', (value) => {
      expect(parseConfig({ ...localEnv, BCRYPT_COST: value }).BCRYPT_COST).toBe(Number(value));
    });

    it.each(['9', '15', 'abc'])('rejects "%s"', (value) => {
      expect(errorMessage({ ...localEnv, BCRYPT_COST: value })).toContain('BCRYPT_COST');
    });
  });
});

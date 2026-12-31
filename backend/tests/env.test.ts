import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withAliases } from '../src/config/env';

// .env files written for other hosts use SMTP_USERNAME / SMTP_PASSWORD / SMTP_FROM.
describe('SMTP variable aliases', () => {
  it('fills the canonical names from the aliases', () => {
    const out = withAliases({ SMTP_USERNAME: 'u@example.com', SMTP_PASSWORD: 'secret', SMTP_FROM: 'Site <u@example.com>' });
    expect(out).toMatchObject({ SMTP_USER: 'u@example.com', SMTP_PASS: 'secret', MAIL_FROM: 'Site <u@example.com>' });
  });

  it('keeps a canonical value when both are set, and treats empty as unset', () => {
    const out = withAliases({ SMTP_USER: 'main@example.com', SMTP_USERNAME: 'alias@example.com', SMTP_PASS: '', SMTP_PASSWORD: 'fallback' });
    expect(out.SMTP_USER).toBe('main@example.com');
    expect(out.SMTP_PASS).toBe('fallback');
  });

  it('does not change the real environment object', () => {
    const source = { SMTP_USERNAME: 'u@example.com' };
    withAliases(source);
    expect(source).toEqual({ SMTP_USERNAME: 'u@example.com' });
  });
});

describe('STORAGE_DIR', () => {
  const backend = path.resolve(__dirname, '..');
  const elsewhere = path.resolve(backend, '../elsewhere');

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    ['./storage', path.join(backend, 'storage')], // relative to backend/, whatever folder the API is started from
    ['', path.join(backend, 'storage')],
    [elsewhere, elsewhere],
  ])('%j becomes an absolute folder that uploads can be saved in', async (value, expected) => {
    vi.stubEnv('STORAGE_DIR', value);
    vi.resetModules();
    const { env } = await vi.importActual<typeof import('../src/config/env')>('../src/config/env');
    const { resolveKey } = await vi.importActual<typeof import('../src/services/storage')>('../src/services/storage');
    expect(env.STORAGE_DIR).toBe(expected);
    expect(resolveKey('private', 'books/a.pdf')).toBe(path.join(expected, 'private', 'books', 'a.pdf'));
  });
});

describe('the address the API listens on', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    ['development', '', '127.0.0.1'], // only this computer: a developer's API may be connected to the live database
    ['production', '', undefined], // every network: hosting panels and containers need it
    ['development', '0.0.0.0', '0.0.0.0'],
    ['production', '127.0.0.1', '127.0.0.1'],
  ])('%s with LISTEN_HOST=%j is %s', async (mode, value, expected) => {
    vi.stubEnv('NODE_ENV', mode);
    vi.stubEnv('LISTEN_HOST', value);
    vi.resetModules();
    const { listenHost } = await vi.importActual<typeof import('../src/config/env')>('../src/config/env');
    expect(listenHost).toBe(expected);
  });
});

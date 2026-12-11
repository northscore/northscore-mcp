import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The config reads the environment once at import, so each test imports a fresh copy
async function loadConfig() {
  vi.resetModules();
  return import('@/config/env.js');
}

beforeEach(() => {
  // Never read a developer's real .env file
  vi.spyOn(process, 'loadEnvFile').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('config', () => {
  it('fails at import without the API key', async () => {
    vi.stubEnv('NORTHSCORE_STATS_API_KEY', '');
    await expect(loadConfig()).rejects.toThrow('NORTHSCORE_STATS_API_KEY is required');
  });

  it('rejects an unknown log level and accepts one in any case', async () => {
    vi.stubEnv('LOG_LEVEL', 'verbose');
    await expect(loadConfig()).rejects.toThrow('LOG_LEVEL must be one of');
    vi.stubEnv('LOG_LEVEL', 'WARN');
    expect((await loadConfig()).config.logLevel).toBe('warn');
  });

  it('strips a trailing slash from both base URLs', async () => {
    vi.stubEnv('NORTHSCORE_API_BASE_URL', 'https://api.test/api/v1/');
    vi.stubEnv('SUPABASE_URL', 'https://directory.test/');
    const { config } = await loadConfig();
    expect(config.apiBaseUrl).toBe('https://api.test/api/v1');
    expect(config.supabaseUrl).toBe('https://directory.test');
  });

  it.each([undefined, ''])('defaults to the production API when the URL is %j', async (value) => {
    vi.stubEnv('NORTHSCORE_API_BASE_URL', value);
    expect((await loadConfig()).config.apiBaseUrl).toBe('https://api.northscore.ca/api/v1');
  });
});

describe('validateConfig', () => {
  it('accepts both Supabase variables or neither', async () => {
    expect((await loadConfig()).validateConfig).not.toThrow();
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', ' ');
    expect((await loadConfig()).validateConfig).not.toThrow();
  });

  it('rejects only one of the two Supabase variables', async () => {
    vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', '');
    expect((await loadConfig()).validateConfig).toThrow('must be set together');
  });

  it('rejects a Supabase URL that is not a URL', async () => {
    vi.stubEnv('SUPABASE_URL', 'directory');
    expect((await loadConfig()).validateConfig).toThrow('must be a valid URL');
  });
});

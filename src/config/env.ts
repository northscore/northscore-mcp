/**
 * Environment configuration for the Northscore MCP server
 */

// Load .env when present (local dev); hosted environments set vars directly
try {
  process.loadEnvFile();
} catch {
  // no .env file — use the process environment as-is
}

// Ordered low → high; the logger relies on this order to filter by severity.
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

interface Config {
  northScoreApiKey: string;
  apiBaseUrl: string;
  logLevel: LogLevel;
  /** Public entity directory (search + page links). Both unset = search off, no links. */
  supabaseUrl: string | undefined;
  supabasePublishableKey: string | undefined;
  /** Pydantic Logfire write token. Unset = no tracing. */
  logfireToken: string | undefined;
  logfireBaseUrl: string;
}

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key];
  if (!value && defaultValue === undefined) {
    throw new Error(`Environment variable ${key} is required but not set`);
  }
  // An empty value counts as unset
  return value || defaultValue!;
}

function getOptionalEnvVar(key: string): string | undefined {
  return process.env[key]?.trim() || undefined;
}

function getLogLevel(): LogLevel {
  const value = getEnvVar('LOG_LEVEL', 'info').toLowerCase();
  if (!LOG_LEVELS.includes(value as LogLevel)) {
    throw new Error(`LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}, got "${value}"`);
  }
  return value as LogLevel;
}

export const config: Config = {
  northScoreApiKey: getEnvVar('NORTHSCORE_STATS_API_KEY'),
  apiBaseUrl: getEnvVar('NORTHSCORE_API_BASE_URL', 'https://api.northscore.ca/api/v1').replace(
    /\/$/,
    '',
  ),
  logLevel: getLogLevel(),
  supabaseUrl: getOptionalEnvVar('SUPABASE_URL')?.replace(/\/$/, ''),
  supabasePublishableKey: getOptionalEnvVar('SUPABASE_PUBLISHABLE_KEY'),
  logfireToken: getOptionalEnvVar('LOGFIRE_TOKEN'),
  logfireBaseUrl: getEnvVar('LOGFIRE_BASE_URL', 'https://logfire-us.pydantic.dev').replace(
    /\/$/,
    '',
  ),
};

/**
 * Validate derived config that the eager getters above can't guarantee.
 * (Required string vars already throw at module load via getEnvVar.)
 */
export function validateConfig(): void {
  if (Boolean(config.supabaseUrl) !== Boolean(config.supabasePublishableKey)) {
    throw new Error('SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set together');
  }
  if (config.supabaseUrl && !URL.canParse(config.supabaseUrl)) {
    throw new Error('SUPABASE_URL must be a valid URL');
  }
}

/**
 * Environment configuration for the Northscore MCP server
 */

// Load .env when present (local dev); hosted environments set vars directly
try {
  process.loadEnvFile();
} catch {
  // no .env file — use the process environment as-is
}

type TransportMode = 'stdio' | 'http';

// Ordered low → high; the logger relies on this order to filter by severity.
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

interface Config {
  northScoreApiKey: string;
  apiBaseUrl: string;
  transport: TransportMode;
  host: string;
  port: number;
  nodeEnv: string;
  logLevel: LogLevel;
  /** Host headers accepted over HTTP (DNS-rebinding protection); unset = SDK default */
  allowedHosts: string[] | undefined;
  /** Required for HTTP transport only — stdio clients are local and unauthenticated */
  supabaseJwtSecret: string;
  /** Public entity directory (search + page links). Both unset = search off, no links. */
  supabaseUrl: string | undefined;
  supabasePublishableKey: string | undefined;
}

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key];
  if (!value && defaultValue === undefined) {
    throw new Error(`Environment variable ${key} is required but not set`);
  }
  return value ?? defaultValue!;
}

function getOptionalEnvVar(key: string): string | undefined {
  return process.env[key]?.trim() || undefined;
}

function getTransport(): TransportMode {
  const value = getEnvVar('MCP_TRANSPORT', 'stdio').toLowerCase();
  if (value !== 'stdio' && value !== 'http') {
    throw new Error(`MCP_TRANSPORT must be "stdio" or "http", got "${value}"`);
  }
  return value;
}

function getLogLevel(): LogLevel {
  const value = getEnvVar('LOG_LEVEL', 'info').toLowerCase();
  if (!LOG_LEVELS.includes(value as LogLevel)) {
    throw new Error(`LOG_LEVEL must be one of ${LOG_LEVELS.join(', ')}, got "${value}"`);
  }
  return value as LogLevel;
}

function getAllowedHosts(): string[] | undefined {
  const hosts = (process.env.MCP_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
  return hosts.length > 0 ? hosts : undefined;
}

export const config: Config = {
  northScoreApiKey: getEnvVar('NORTHSCORE_STATS_API_KEY'),
  apiBaseUrl: getEnvVar('NORTHSCORE_API_BASE_URL', 'https://api.northscore.ca/api/v1').replace(
    /\/$/,
    '',
  ),
  transport: getTransport(),
  host: getEnvVar('HOST', '127.0.0.1'),
  port: parseInt(getEnvVar('PORT', '3002'), 10),
  nodeEnv: getEnvVar('NODE_ENV', 'development'),
  logLevel: getLogLevel(),
  allowedHosts: getAllowedHosts(),
  supabaseJwtSecret: getEnvVar('SUPABASE_JWT_SECRET', ''),
  supabaseUrl: getOptionalEnvVar('SUPABASE_URL')?.replace(/\/$/, ''),
  supabasePublishableKey: getOptionalEnvVar('SUPABASE_PUBLISHABLE_KEY'),
};

/**
 * Validate derived config that the eager getters above can't guarantee.
 * (Required string vars already throw at module load via getEnvVar.)
 */
export function validateConfig(): void {
  if (Number.isNaN(config.port) || config.port <= 0) {
    throw new Error('PORT must be a positive integer');
  }
  if (config.transport === 'http' && !config.supabaseJwtSecret) {
    throw new Error('SUPABASE_JWT_SECRET is required when MCP_TRANSPORT=http');
  }
  if (Boolean(config.supabaseUrl) !== Boolean(config.supabasePublishableKey)) {
    throw new Error('SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY must be set together');
  }
  if (config.supabaseUrl && !URL.canParse(config.supabaseUrl)) {
    throw new Error('SUPABASE_URL must be a valid URL');
  }
}

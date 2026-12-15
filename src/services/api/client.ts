import { cached } from '../../cache.js';
import { config } from '../../config/env.js';
import { API_TIMEOUT_MS, SERVER_VERSION } from '../../constants/index.js';
import { errorMessage } from '../../errors.js';
import { SpanKind } from '@opentelemetry/api';
import { logger } from '../../logger.js';
import { failSpan, traceHeaders, withSpan } from '../../tracing.js';
import type { ApiEnvelope } from '../../types/api.js';
import { isApiError, isSuccessEnvelope } from '../../types/api.js';

/** Query values: repeat the param for arrays; unset values and empty arrays are skipped. */
export type QueryParams = Record<string, string | number | readonly string[] | undefined>;

/**
 * Northscore API failure. `type` is a stable label for tools to branch on;
 * `details` carries the API's own details (plus `retry_after_seconds` on 429/503).
 */
export type ApiErrorType =
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMIT'
  | 'SERVER_ERROR'
  | 'API_ERROR'
  | 'TIMEOUT'
  | 'NETWORK_ERROR';

export class NorthscoreApiClientError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public type: ApiErrorType,
    public details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'NorthscoreApiClientError';
  }
}

const ERROR_TYPES: Readonly<Record<number, ApiErrorType>> = {
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  422: 'VALIDATION_ERROR',
  429: 'RATE_LIMIT',
};

/** API answers caused by a bad id or filter in the tool call, not by a fault on either side. */
const INPUT_ERRORS: ReadonlySet<ApiErrorType> = new Set(['NOT_FOUND', 'VALIDATION_ERROR']);

function errorType(status: number): ApiErrorType {
  return ERROR_TYPES[status] ?? (status >= 500 ? 'SERVER_ERROR' : 'API_ERROR');
}

function buildQuery(params: QueryParams): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (typeof value === 'string' || typeof value === 'number') query.append(key, String(value));
    else for (const item of value) query.append(key, item);
  }
  const text = query.toString();
  return text ? `?${text}` : '';
}

async function toApiError(response: Response): Promise<NorthscoreApiClientError> {
  const body: unknown = await response.json().catch(() => null);
  const retryAfter = Number(response.headers.get('retry-after'));
  const details: Record<string, unknown> = {
    ...(isApiError(body) ? body.error.details : {}),
    ...(retryAfter > 0 && { retry_after_seconds: retryAfter }),
  };
  const message = isApiError(body)
    ? body.error.message
    : response.statusText || `HTTP error ${response.status}`;
  return new NorthscoreApiClientError(
    message,
    response.status,
    errorType(response.status),
    details,
  );
}

/**
 * GET an API endpoint and return the full `StandardResponse` body, so callers
 * can read fields next to `data` (`has_more`, `failed_leagues`).
 *
 * Answers are reused for `cacheSeconds`, keyed by the upstream request, so many
 * callers asking for the same thing cost one API call. A partial games list
 * (some leagues failed) is not kept: the next call should try again.
 */
export function fetchEnvelope<T>(
  endpoint: string,
  params: QueryParams,
  { cacheSeconds, timeoutMs = API_TIMEOUT_MS }: { cacheSeconds: number; timeoutMs?: number },
): Promise<ApiEnvelope<T> & { data: T }> {
  const path = `${endpoint}${buildQuery(params)}`;
  return cached(`api:${path}`, () => request<T>(path, timeoutMs), {
    ttlSeconds: cacheSeconds,
    shouldCache: (body) => !body.failed_leagues?.length,
  });
}

function request<T>(path: string, timeoutMs: number): Promise<ApiEnvelope<T> & { data: T }> {
  // The span names the endpoint only: the query string is left out
  const endpoint = path.split('?', 1)[0]!;
  const attributes = { 'http.request.method': 'GET', 'url.path': endpoint };

  return withSpan(`GET ${endpoint}`, { kind: SpanKind.CLIENT, attributes }, async (span) => {
    const startedAt = Date.now();

    try {
      const response = await fetch(`${config.apiBaseUrl}${path}`, {
        headers: {
          ...traceHeaders(),
          'X-API-KEY': config.northScoreApiKey,
          // Names this server to the API
          'X-Northscore-Client': `mcp/${SERVER_VERSION}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      span.setAttribute('http.response.status_code', response.status);
      if (!response.ok) throw await toApiError(response);

      const body: unknown = await response.json().catch(() => null);
      if (!isSuccessEnvelope<T>(body)) {
        throw new NorthscoreApiClientError('API returned no data', 502, 'API_ERROR');
      }
      if (body.failed_leagues?.length) span.setAttribute('northscore.partial', true);
      logger.debug('API request ok', { endpoint: path, ms: Date.now() - startedAt });
      return body;
    } catch (error) {
      const failure = toClientError(error);
      const fault = !INPUT_ERRORS.has(failure.type);
      failSpan(span, failure.type, { fault });
      // Never log the API key; the path holds only filters
      (fault ? logger.error : logger.warn)('API request failed', {
        endpoint: path,
        ms: Date.now() - startedAt,
        status: failure.statusCode,
        error: failure.message,
      });
      throw failure;
    }
  });
}

function toClientError(error: unknown): NorthscoreApiClientError {
  if (error instanceof NorthscoreApiClientError) return error;
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return new NorthscoreApiClientError('Request timeout', 408, 'TIMEOUT');
  }
  return new NorthscoreApiClientError(`Network error: ${errorMessage(error)}`, 0, 'NETWORK_ERROR');
}

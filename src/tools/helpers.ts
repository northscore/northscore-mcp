/**
 * Shared helpers for MCP tool implementations.
 */

import type { CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { CHARACTER_LIMIT } from '../constants/index.js';
import { ToolError } from '../errors.js';
import { logger } from '../logger.js';
import { NorthscoreApiClientError } from '../services/index.js';

/** Successful result: short readable text plus the data as `structuredContent`. */
export function successResult(text: string, data: Record<string, unknown>): CallToolResult {
  const size = JSON.stringify(data).length;
  // Safety net: refuse an oversized result rather than silently cutting it
  if (size > CHARACTER_LIMIT) {
    return errorResult(
      new ToolError(
        `The result is too large (${size} characters). Narrow the request: fewer leagues or teams, or a shorter date range.`,
      ),
    );
  }
  return { content: [{ type: 'text', text }], structuredContent: data };
}

const validationErrorsSchema = z.array(
  z.object({ location: z.string().optional(), message: z.string() }),
);

function validationDetails(details: Record<string, unknown>): string {
  const parsed = validationErrorsSchema.safeParse(details.errors);
  if (!parsed.success || parsed.data.length === 0) return '';
  return ` ${parsed.data.map((e) => `${e.location ?? 'request'}: ${e.message}`).join('; ')}.`;
}

/** An actionable message for each class of API failure. */
export function describeApiError(error: NorthscoreApiClientError): string {
  const retryAfter = error.details.retry_after_seconds;
  const wait = typeof retryAfter === 'number' ? ` Retry in ${retryAfter} seconds.` : '';
  const { detail } = error.details;
  const reason = typeof detail === 'string' ? detail : error.message;

  switch (error.type) {
    case 'VALIDATION_ERROR':
      return `The Northscore API rejected the request.${validationDetails(error.details)} Check the ids with search_leagues.`;
    case 'RATE_LIMIT':
      return `The Northscore API is rate limiting requests.${wait || ' Retry shortly.'}`;
    case 'SERVER_ERROR': {
      const reason =
        typeof error.details.detail === 'string' ? error.details.detail : error.message;
      return `Northscore data is temporarily unavailable (${reason}).${wait || ' Retry shortly.'}`;
    }
    case 'TIMEOUT':
      return 'The Northscore API took too long to answer. Retry, or narrow the request.';
    case 'NETWORK_ERROR':
      return 'Could not reach the Northscore API. Retry shortly.';
    case 'API_KEY_EXPIRED':
      return 'The server is not authorized to call the Northscore API. This is a server configuration problem.';
    default:
      return `The Northscore API returned an error: ${reason}.`;
  }
}

export function errorResult(error: unknown): CallToolResult {
  let message: string;
  if (error instanceof ToolError) message = error.message;
  else if (error instanceof NorthscoreApiClientError) message = describeApiError(error);
  else message = 'Unexpected server error. Retry, and report it if it persists.';

  logger.warn('Tool returned error', {
    error: error instanceof Error ? error.message : String(error),
  });
  return { content: [{ type: 'text', text: message }], isError: true };
}

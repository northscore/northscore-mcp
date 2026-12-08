/**
 * Shared helpers for MCP tool implementations.
 */

import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import type {
  CallToolResult,
  McpServer,
  ToolAnnotations,
  ToolCallback,
} from '@modelcontextprotocol/server';
import { z } from 'zod';
import { CHARACTER_LIMIT } from '../constants/index.js';
import { ToolError, errorMessage } from '../errors.js';
import { logger } from '../logger.js';
import { NorthscoreApiClientError } from '../services/index.js';

/**
 * Successful result: the data as `structuredContent`, and the same JSON (minified) as text
 * for clients that only read `content`, as the spec asks.
 */
export function successResult(
  data: Record<string, unknown>,
  meta?: Record<string, unknown>,
): CallToolResult {
  const text = JSON.stringify(data);
  // Safety net: refuse an oversized result rather than silently cutting it
  if (text.length > CHARACTER_LIMIT) {
    return errorResult(
      new ToolError(
        `The result is too large (${text.length} characters). Narrow the request: fewer leagues or teams, or a shorter date range.`,
      ),
    );
  }
  return {
    content: [{ type: 'text', text }],
    structuredContent: data,
    ...(meta && { _meta: meta }),
  };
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

  switch (error.type) {
    case 'VALIDATION_ERROR':
      return `The Northscore API rejected the request.${validationDetails(error.details)} Check the ids with search_leagues.`;
    case 'RATE_LIMIT':
      return `The Northscore API is rate limiting requests.${wait || ' Retry shortly.'}`;
    case 'SERVER_ERROR': {
      // Only the /games message naming the failed leagues is meant for callers
      const failed =
        typeof detail === 'string' && detail.startsWith('Could not load games')
          ? ` ${detail}.`
          : '';
      return `Northscore data is temporarily unavailable.${failed}${wait || ' Retry shortly.'}`;
    }
    case 'TIMEOUT':
      return 'The Northscore API took too long to answer. Retry, or narrow the request.';
    case 'NETWORK_ERROR':
      return 'Could not reach the Northscore API. Retry shortly.';
    case 'FORBIDDEN':
      return 'The server is not authorized to call the Northscore API. This is a server configuration problem.';
    case 'NOT_FOUND':
      return 'The Northscore API has no data for this request. Check the ids with search_leagues.';
    case 'API_ERROR':
      return `The Northscore API returned an error (HTTP ${error.statusCode}).`;
  }
}

export function errorResult(error: unknown): CallToolResult {
  let message: string;
  if (error instanceof ToolError) message = error.message;
  else if (error instanceof NorthscoreApiClientError) message = describeApiError(error);
  else message = 'Unexpected server error. Retry, and report it if it persists.';

  logger.warn('Tool returned error', {
    error: errorMessage(error),
  });
  return { content: [{ type: 'text', text: message }], isError: true };
}

interface ToolContract<Input extends z.ZodType, Output extends z.ZodType<Record<string, unknown>>> {
  name: string;
  title: string;
  description: string;
  annotations: ToolAnnotations;
  inputSchema: Input;
  outputSchema: Output;
}

interface ViewOptions<Output> {
  /** `ui://` resource that draws this tool's result in hosts with MCP Apps support */
  resourceUri: string;
  /** Extra data for the view only; it goes in the result's `_meta`, which the model does not read */
  meta?: (output: Output) => Promise<Record<string, unknown>>;
}

/** Register a contract tool: `run` returns the structured result, or throws for an error result. */
export function registerTool<
  Input extends z.ZodType,
  Output extends z.ZodType<Record<string, unknown>>,
>(
  server: McpServer,
  { name, ...config }: ToolContract<Input, Output>,
  run: (input: z.output<Input>) => Promise<z.output<Output>>,
  view?: ViewOptions<z.output<Output>>,
): void {
  const handler = async (input: z.output<Input>): Promise<CallToolResult> => {
    try {
      const output = await run(input);
      return successResult(output, await view?.meta?.(output));
    } catch (error) {
      return errorResult(error);
    }
  };
  // The SDK's callback type cannot be resolved for a generic schema; `run` carries the real types
  const callback = handler as ToolCallback<Input>;
  if (!view) {
    server.registerTool(name, config, callback);
    return;
  }
  registerAppTool(
    server,
    name,
    { ...config, _meta: { ui: { resourceUri: view.resourceUri } } },
    callback,
  );
}

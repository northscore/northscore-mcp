/**
 * The hosted server as one web-standard handler: `Request` in, `Response` out.
 *
 * Public and read-only, with no login. `createMcpHandler` builds a fresh server
 * per request and serves both protocol eras (2026-07-28 and 2025-era clients).
 * Per-IP rate limiting sits in front of this, at the Vercel firewall.
 */

import {
  CLIENT_INFO_META_KEY,
  createMcpHandler,
  originValidationResponse,
} from '@modelcontextprotocol/server';
import { SpanKind, type Attributes } from '@opentelemetry/api';
import { logger } from './logger.js';
import { createServer, SERVER_INFO } from './server.js';
import { flushTraces, setupTracing } from './tracing-setup.js';
import { failSpan, withSpan } from './tracing.js';

setupTracing(SERVER_INFO.version);

/** Tool inputs are a few hundred bytes; anything near this size is not a real call. */
const MAX_BODY_BYTES = 100_000;
/** JSON-RPC batches left the spec in 2025; a small cap keeps one request from being 100 calls. */
const MAX_BATCH_SIZE = 5;

/**
 * Browser origins that may call the server (the spec requires an Origin check). Requests
 * with no Origin header, which is every server-side client, are not affected.
 */
const ALLOWED_ORIGINS = [
  'northscore.ca',
  'www.northscore.ca',
  'mcp.northscore.ca',
  'claude.ai',
  'claude.com',
  'chatgpt.com',
  'chat.openai.com',
  'localhost',
  '127.0.0.1',
];

const mcp = createMcpHandler(createServer, {
  onerror: (error) => logger.error('Error handling MCP request', { error: error.message }),
});

function rejection(status: number, message: string, code = -32600): Response {
  return Response.json({ jsonrpc: '2.0', error: { code, message }, id: null }, { status });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isListenRequest(body: unknown): boolean {
  return isRecord(body) && body.method === 'subscriptions/listen';
}

/** A short label is enough to count clients; the value is whatever the client sends. */
const MAX_CLIENT_LABEL = 64;

/**
 * Which app is calling ("claude-ai", "ChatGPT"), for usage counts. A 2025-era client says
 * so once, in `initialize`; a 2026-07-28 client says so in `_meta` on every request.
 */
function clientAttributes(body: unknown): Attributes {
  const message: unknown = Array.isArray(body) ? body[0] : body;
  if (!isRecord(message) || !isRecord(message.params)) return {};
  const { clientInfo, _meta: meta } = message.params;
  const info = isRecord(clientInfo)
    ? clientInfo
    : isRecord(meta)
      ? meta[CLIENT_INFO_META_KEY]
      : undefined;
  if (!isRecord(info)) return {};

  const label = (value: unknown): string | undefined =>
    typeof value === 'string' && value ? value.slice(0, MAX_CLIENT_LABEL) : undefined;
  return { 'mcp.client.name': label(info.name), 'mcp.client.version': label(info.version) };
}

async function handlePost(request: Request): Promise<{ response: Response; rejected?: string }> {
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) {
    return { response: rejection(413, 'Request body too large'), rejected: 'body_too_large' };
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { response: rejection(400, 'Request body is not valid JSON'), rejected: 'invalid_json' };
  }
  if (Array.isArray(body) && body.length > MAX_BATCH_SIZE) {
    return {
      response: rejection(400, `Send at most ${MAX_BATCH_SIZE} messages in one request`),
      rejected: 'batch_too_large',
    };
  }
  // A listen stream would hold a function open with nothing to send
  if (isListenRequest(body)) {
    return {
      response: rejection(404, 'This server has no subscriptions', -32601),
      rejected: 'no_subscriptions',
    };
  }

  // The body stream is used up, so hand the parsed body over
  return withSpan(
    'POST /mcp',
    { kind: SpanKind.SERVER, attributes: clientAttributes(body) },
    async (span) => {
      const response = await mcp.fetch(request, { parsedBody: body });
      span.setAttribute('http.response.status_code', response.status);
      return { response };
    },
  );
}

export async function handleMcp(request: Request): Promise<Response> {
  const badOrigin = originValidationResponse(request, ALLOWED_ORIGINS);
  if (badOrigin) {
    await recordRejection('origin_not_allowed', badOrigin.status);
    flushTraces(badOrigin);
    return badOrigin;
  }
  if (request.method !== 'POST') return mcp.fetch(request);

  try {
    const { response, rejected } = await handlePost(request);
    if (rejected) await recordRejection(rejected, response.status);
    flushTraces(response);
    return response;
  } catch (error) {
    // The failed span is already recorded; send it before the error reaches the platform
    flushTraces();
    throw error;
  }
}

/** A request turned away before it reached the MCP server, as a failed span with its reason. */
function recordRejection(reason: string, status: number): Promise<void> {
  const attributes = { 'http.response.status_code': status };
  return withSpan('POST /mcp', { kind: SpanKind.SERVER, attributes }, (span) => {
    failSpan(span, reason, { fault: status >= 500 }); // a 4xx rejection is the client's mistake
    return Promise.resolve();
  });
}

export function handleHealth(): Response {
  return Response.json({ status: 'ok', name: SERVER_INFO.name, version: SERVER_INFO.version });
}

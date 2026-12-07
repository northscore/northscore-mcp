/**
 * The hosted server as one web-standard handler: `Request` in, `Response` out.
 *
 * Public and read-only, with no login. `createMcpHandler` builds a fresh server
 * per request and serves both protocol eras (2026-07-28 and 2025-era clients).
 * Per-IP rate limiting sits in front of this, at the Vercel firewall.
 */

import { createMcpHandler, originValidationResponse } from '@modelcontextprotocol/server';
import { logger } from './logger.js';
import { createServer, SERVER_INFO } from './server.js';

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

function isListenRequest(body: unknown): boolean {
  return (
    typeof body === 'object' &&
    body !== null &&
    'method' in body &&
    body.method === 'subscriptions/listen'
  );
}

export async function handleMcp(request: Request): Promise<Response> {
  const badOrigin = originValidationResponse(request, ALLOWED_ORIGINS);
  if (badOrigin) return badOrigin;
  if (request.method !== 'POST') return mcp.fetch(request);

  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) return rejection(413, 'Request body too large');

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return rejection(400, 'Request body is not valid JSON');
  }
  if (Array.isArray(body) && body.length > MAX_BATCH_SIZE) {
    return rejection(400, `Send at most ${MAX_BATCH_SIZE} messages in one request`);
  }
  // A listen stream would hold a function open with nothing to send
  if (isListenRequest(body)) return rejection(404, 'This server has no subscriptions', -32601);
  // The body stream is used up, so hand the parsed body over
  return mcp.fetch(request, { parsedBody: body });
}

export function handleHealth(): Response {
  return Response.json({ status: 'ok', name: SERVER_INFO.name, version: SERVER_INFO.version });
}

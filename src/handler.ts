/**
 * The hosted server as one web-standard handler: `Request` in, `Response` out.
 *
 * Public and read-only, with no login. `createMcpHandler` builds a fresh server
 * per request and serves both protocol eras (2026-07-28 and 2025-era clients).
 * Per-IP rate limiting sits in front of this, at the Vercel firewall.
 */

import { createMcpHandler } from '@modelcontextprotocol/server';
import { logger } from './logger.js';
import { createServer, SERVER_INFO } from './server.js';

/** Tool inputs are a few hundred bytes; anything near this size is not a real call. */
const MAX_BODY_BYTES = 100_000;
/** JSON-RPC batches left the spec in 2025; a small cap keeps one request from being 100 calls. */
const MAX_BATCH_SIZE = 5;

const mcp = createMcpHandler(createServer, {
  onerror: (error) => logger.error('Error handling MCP request', { error: error.message }),
});

function rejection(status: number, message: string): Response {
  return Response.json({ jsonrpc: '2.0', error: { code: -32600, message }, id: null }, { status });
}

export async function handleMcp(request: Request): Promise<Response> {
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
  // The body stream is used up, so hand the parsed body over
  return mcp.fetch(request, { parsedBody: body });
}

export function handleHealth(): Response {
  return Response.json({ status: 'ok', name: SERVER_INFO.name, version: SERVER_INFO.version });
}

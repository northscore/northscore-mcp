import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { APP_VIEW_CACHE_HINT_MS, LIST_CACHE_HINT_MS } from '@/constants/index.js';
import { TOOLS } from '@/contract/index.js';
import { handleHealth, handleMcp } from '@/handler.js';
import { APP_URI } from '@/ui/resource.js';
import { apiGame, envelope, json, mockFetch } from '../support/fixtures.js';

const URL_MCP = 'https://mcp.test/mcp';

function post(body: string): Promise<Response> {
  return handleMcp(
    new Request(URL_MCP, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body,
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('hosted handler', () => {
  it('serves the tools to a real client with no login', async () => {
    const upstream = mockFetch({ api: () => json(envelope([apiGame()])) });
    // The client talks to the handler directly; only the API call goes to the mock
    const transport = new StreamableHTTPClientTransport(new URL(URL_MCP), {
      fetch: (input, init) => handleMcp(new Request(input, init)),
    });
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(transport);

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(TOOLS.map((tool) => tool.name));

    const result = await client.callTool({
      name: 'get_games',
      arguments: { league_ids: ['cebl'] },
    });
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toMatchObject({ count: 1 });
    expect(upstream).toHaveBeenCalled();
    await client.close();
  });

  it('tells 2026-07-28 clients how long to keep the tool list and the view, but never a tool result', async () => {
    mockFetch({ api: () => json(envelope([apiGame()])) });
    const transport = new StreamableHTTPClientTransport(new URL(URL_MCP), {
      fetch: (input, init) => handleMcp(new Request(input, init)),
    });
    const client = new Client(
      { name: 'test', version: '1.0.0' },
      { versionNegotiation: { mode: { pin: '2026-07-28' } } },
    );
    await client.connect(transport);

    const list = { ttlMs: LIST_CACHE_HINT_MS, cacheScope: 'public' };
    expect(await client.listTools()).toMatchObject(list);
    expect(await client.discover()).toMatchObject(list);
    expect(await client.readResource({ uri: APP_URI })).toMatchObject({
      ttlMs: APP_VIEW_CACHE_HINT_MS,
      cacheScope: 'public',
    });
    const result = await client.callTool({
      name: 'get_games',
      arguments: { league_ids: ['cebl'] },
    });
    expect(result).not.toHaveProperty('ttlMs');
    expect(result).not.toHaveProperty('cacheScope');
    await client.close();
  });

  it('rejects oversized bodies, bad JSON and large batches before any work', async () => {
    expect((await post('x'.repeat(100_001))).status).toBe(413);
    expect((await post('{not json')).status).toBe(400);

    const call = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
    const batch = await post(JSON.stringify(Array.from({ length: 6 }, () => call)));
    expect(batch.status).toBe(400);
    expect(await batch.json()).toMatchObject({ error: { message: expect.stringContaining('5') } });
  });

  it('refuses an unknown browser origin and a listen stream', async () => {
    const list = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    const request = (origin: string) =>
      new Request(URL_MCP, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin },
        body: list,
      });
    expect((await handleMcp(request('https://evil.example'))).status).toBe(403);
    expect((await handleMcp(request('https://claude.ai'))).status).not.toBe(403);

    const listen = await post(
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'subscriptions/listen' }),
    );
    expect(listen.status).toBe(404);
  });

  it('answers the health check', async () => {
    expect(await handleHealth().json()).toMatchObject({ status: 'ok', name: 'northscore-mcp' });
  });
});

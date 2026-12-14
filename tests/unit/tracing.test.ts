import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { SpanStatusCode } from '@opentelemetry/api';
import {
  InMemorySpanExporter,
  NodeTracerProvider,
  SimpleSpanProcessor,
} from '@opentelemetry/sdk-trace-node';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { handleMcp } from '@/handler.js';
import { fetchEnvelope } from '@/services/api/client.js';
import { apiError, apiGame, envelope, json, mockFetch } from '../support/fixtures.js';

const URL_MCP = 'https://mcp.test/mcp';

// The hosted server registers a Logfire exporter; the tests collect the same spans in memory
const exporter = new InMemorySpanExporter();
beforeAll(() => {
  new NodeTracerProvider({ spanProcessors: [new SimpleSpanProcessor(exporter)] }).register();
});
afterEach(() => {
  exporter.reset();
  vi.unstubAllGlobals();
});

async function callGetGames(): Promise<ReturnType<typeof mockFetch>> {
  const upstream = mockFetch({ api: () => json(envelope([apiGame()])) });
  const transport = new StreamableHTTPClientTransport(new URL(URL_MCP), {
    fetch: (input, init) => handleMcp(new Request(input, init)),
  });
  const client = new Client({ name: 'test-client', version: '9.9.9' });
  await client.connect(transport);
  await client.callTool({ name: 'get_games', arguments: { league_ids: ['cebl'] } });
  await client.close();
  return upstream;
}

describe('tracing', () => {
  it('records a tool call as one trace: request, tool, API call', async () => {
    await callGetGames();
    const spans = exporter.getFinishedSpans();

    const tool = spans.find((span) => span.name === 'tools/call get_games');
    const api = spans.find((span) => span.name === 'GET /games');
    expect(tool).toBeDefined();
    expect(api).toMatchObject({
      attributes: { 'url.path': '/games', 'http.response.status_code': 200 },
    });

    const traceId = tool!.spanContext().traceId;
    expect(api!.spanContext().traceId).toBe(traceId);
    const request = spans.find(
      (span) => span.name === 'POST /mcp' && span.spanContext().traceId === traceId,
    );
    expect(request).toMatchObject({ attributes: { 'http.response.status_code': 200 } });
  });

  it('records which client is calling', async () => {
    await callGetGames();
    const named = exporter
      .getFinishedSpans()
      .filter((span) => span.attributes['mcp.client.name'] === 'test-client');
    expect(named.length).toBeGreaterThan(0);
    expect(named[0]!.attributes['mcp.client.version']).toBe('9.9.9');
  });

  it('continues the trace into the Northscore API', async () => {
    const upstream = await callGetGames();
    const headers = new Headers(upstream.mock.calls[0]![1]?.headers);
    const api = exporter.getFinishedSpans().find((span) => span.name === 'GET /games')!;
    expect(headers.get('traceparent')).toContain(api.spanContext().traceId);
  });

  it('keeps arguments, the API key and the query string out of every span', async () => {
    await callGetGames();
    const recorded = JSON.stringify(
      exporter.getFinishedSpans().map((span) => [span.name, span.attributes, span.events]),
    );
    expect(recorded).not.toContain('test-key');
    expect(recorded).not.toContain('cebl');
    expect(recorded).not.toContain('league_ids');
  });

  it('records a rejected request with its reason', async () => {
    const response = await handleMcp(
      new Request(URL_MCP, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{not json',
      }),
    );
    expect(response.status).toBe(400);
    expect(exporter.getFinishedSpans()).toMatchObject([
      {
        name: 'POST /mcp',
        attributes: { 'error.type': 'invalid_json', 'http.response.status_code': 400 },
        status: { code: SpanStatusCode.UNSET },
      },
    ]);
  });

  it.each([
    [422, 'VALIDATION_ERROR', SpanStatusCode.UNSET],
    [404, 'NOT_FOUND', SpanStatusCode.UNSET],
    [429, 'RATE_LIMIT', SpanStatusCode.ERROR],
    [500, 'SERVER_ERROR', SpanStatusCode.ERROR],
  ])('labels an API %i as %s (span status code %i)', async (status, errorType, code) => {
    mockFetch({ api: () => json(apiError(status, 'no'), { status }) });
    await fetchEnvelope('/games', {}, { cacheSeconds: 0 }).catch(() => undefined);

    const api = exporter.getFinishedSpans().find((span) => span.name === 'GET /games');
    expect(api).toMatchObject({ attributes: { 'error.type': errorType }, status: { code } });
  });
});

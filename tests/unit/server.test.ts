import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOOLS } from '@/contract/index.js';
import { clearEntityCache } from '@/services/entities.js';
import { createServer } from '@/server.js';
import { apiGame, apiStanding, entityRow, envelope, json, mockFetch } from '../support/fixtures.js';

let client: Client;

beforeEach(async () => {
  const server = createServer();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: 'test', version: '1.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
});

afterEach(async () => {
  await client.close();
  vi.unstubAllGlobals();
  clearEntityCache();
});

function structured(result: Awaited<ReturnType<Client['callTool']>>): object {
  expect(result.isError).not.toBe(true);
  expect(result.content[0]).toMatchObject({ type: 'text' });
  if (!result.structuredContent) throw new Error('structuredContent is missing');
  return result.structuredContent;
}

describe('tools/list', () => {
  it('lists the four tools in the contract order with annotations and schemas', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(TOOLS.map((tool) => tool.name));
    for (const tool of tools) {
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
      expect(tool.annotations?.openWorldHint).toBeTypeOf('boolean');
      expect(tool.title).toBeTruthy();
      expect(tool.outputSchema).toBeDefined();
    }
  });
});

describe('tool calls', () => {
  it('search_leagues returns validated structured results', async () => {
    mockFetch({
      directory: (url) =>
        json(
          url.pathname.endsWith('/rpc/search_entities')
            ? [
                {
                  id: 'cebl_calgary',
                  name: 'Calgary Surge',
                  kind: 'team',
                  sport: 'basketball',
                  href: '/cebl/teams/calgary',
                  logo: null,
                  rank: 2,
                },
              ]
            : [entityRow('cebl_calgary', { parent_id: 'cebl' })],
        ),
    });
    const output = structured(
      await client.callTool({ name: 'search_leagues', arguments: { query: 'calgary' } }),
    );
    expect(output).toMatchObject({
      count: 1,
      results: [{ entity_id: 'cebl_calgary', league_entity_id: 'cebl' }],
    });
  });

  it('get_games and find_next_game return validated structured results', async () => {
    mockFetch({
      api: () => json(envelope([apiGame()], { has_more: false })),
      directory: () => json([]),
    });
    const games = structured(
      await client.callTool({
        name: 'get_games',
        arguments: { team_ids: ['usports_wbb_carleton'] },
      }),
    );
    expect(games).toMatchObject({ count: 1, partial: false });

    const next = structured(
      await client.callTool({
        name: 'find_next_game',
        arguments: { team_id: 'usports_wbb_carleton' },
      }),
    );
    expect(next).toMatchObject({ team_id: 'usports_wbb_carleton', partial: false });
  });

  it('get_standings returns validated structured results', async () => {
    mockFetch({ api: () => json(envelope([apiStanding('Barrie', 1)])), directory: () => json([]) });
    const output = structured(
      await client.callTool({ name: 'get_standings', arguments: { league_id: 'chl_ohl' } }),
    );
    expect(output).toMatchObject({ league: { entity_id: 'chl_ohl' }, tables: [{ title: null }] });
  });

  it('accepts get_games with every id list at its maximum', async () => {
    mockFetch({ api: () => json(envelope([])), directory: () => json([]) });
    const result = await client.callTool({
      name: 'get_games',
      arguments: {
        league_ids: Array<string>(15).fill('cebl'),
        organization_ids: Array<string>(10).fill('chl'),
        team_ids: Array<string>(20).fill('cebl_calgary'),
        sport: 'basketball',
        status: 'all',
        timezone: 'America/Toronto',
        start_date: '2026-12-01',
        end_date: '2026-12-02',
        limit: 100,
        order: 'asc',
      },
    });
    expect(result.isError).not.toBe(true);
    expect(JSON.parse((result.content[0] as { text: string }).text)).toEqual(
      result.structuredContent,
    );
  });

  it('rejects invalid input before any network call', async () => {
    const fetchMock = mockFetch({});
    const result = await client.callTool({
      name: 'get_games',
      arguments: { team_ids: ['Calgary Surge'], limit: 500 },
    });
    expect(result.isError).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns an actionable tool error when the API fails', async () => {
    mockFetch({
      api: () => json({ error: { code: 503, message: 'down', details: {} } }, { status: 503 }),
    });
    const result = await client.callTool({ name: 'get_games', arguments: {} });
    expect(result.isError).toBe(true);
    expect(result.content[0]).toMatchObject({
      text: expect.stringContaining('temporarily unavailable'),
    });
  });
});

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleMcp } from '@/handler.js';
import { clearEntityCache } from '@/services/entities.js';
import { LOGOS_META_KEY } from '@/contract/index.js';
import { APP_URI, CARD_DESCRIPTION } from '@/ui/resource.js';
import { apiGame, entityRow, envelope, json, mockFetch } from '../support/fixtures.js';

async function connect(): Promise<Client> {
  const transport = new StreamableHTTPClientTransport(new URL('https://mcp.test/mcp'), {
    fetch: (input, init) => handleMcp(new Request(input, init)),
  });
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(transport);
  return client;
}

afterEach(() => {
  vi.unstubAllGlobals();
  clearEntityCache();
});

describe('MCP Apps view', () => {
  it('links games, standings and next game to the view, and leaves search as data only', async () => {
    const client = await connect();
    const { tools } = await client.listTools();
    const linked = Object.fromEntries(
      tools.map((tool) => [tool.name, (tool._meta?.ui as { resourceUri?: string })?.resourceUri]),
    );
    expect(linked).toEqual({
      search_leagues: undefined,
      get_games: APP_URI,
      get_standings: APP_URI,
      find_next_game: APP_URI,
    });
    await client.close();
  });

  it('serves one self-contained page that may load images from northscore.ca only', async () => {
    const client = await connect();
    const { contents } = await client.readResource({ uri: APP_URI });
    const [page] = contents;
    expect(page).toMatchObject({
      uri: APP_URI,
      mimeType: 'text/html;profile=mcp-app',
      _meta: {
        ui: { csp: { resourceDomains: ['https://northscore.ca'] } },
        'openai/widgetDescription': CARD_DESCRIPTION,
      },
    });
    const html = page && 'text' in page ? page.text : '';
    expect(html).toContain('<main id="root"');
    // Everything is inlined: no script, stylesheet or font is fetched
    expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=|https?:\/\/fonts\./);
    await client.close();
  });

  it('sends team logos to the view in _meta, not in the data the model reads', async () => {
    mockFetch({
      api: () => json(envelope([apiGame()])),
      directory: (url) =>
        json(
          String(url).includes('usports_wbb_carleton')
            ? [entityRow('usports_wbb_carleton', { logo: '/img/usports/team_logos/carleton.png' })]
            : [],
        ),
    });
    const client = await connect();
    const result = await client.callTool({
      name: 'get_games',
      arguments: { league_ids: ['usports_wbb'] },
    });
    expect(result._meta?.[LOGOS_META_KEY]).toEqual({
      usports_wbb_carleton: 'https://northscore.ca/img/usports/team_logos/carleton.png',
    });
    expect(JSON.stringify(result.structuredContent)).not.toContain('team_logos');
    await client.close();
  });
});

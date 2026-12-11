/**
 * Shared MCP server factory — used by both stdio and Streamable HTTP entries.
 */

import { McpServer, type Implementation } from '@modelcontextprotocol/server';
import {
  findNextGameTool,
  getGamesTool,
  getStandingsTool,
  LOGOS_META_KEY,
  searchLeaguesTool,
  SERVER_INSTRUCTIONS,
} from './contract/index.js';
import {
  findNextGame,
  getGames,
  getStandings,
  searchLeagues,
  teamLogos,
} from './services/index.js';
import { APP_VIEW_CACHE_HINT_MS, LIST_CACHE_HINT_MS } from './constants/index.js';
import { registerTool } from './tools/helpers.js';
import { APP_URI, registerAppView } from './ui/resource.js';

// description, websiteUrl and icons mirror server.json (a test keeps them equal)
export const SERVER_INFO: Implementation = {
  name: 'northscore-mcp',
  title: 'Northscore',
  version: '1.0.1',
  description: 'Canadian sports schedules, live scores, results and standings, from Northscore.',
  websiteUrl: 'https://northscore.ca/ai',
  icons: [
    {
      src: 'https://northscore.ca/manifest-icon-512.maskable.png',
      mimeType: 'image/png',
      sizes: ['512x512'],
    },
  ],
};

export function createServer(): McpServer {
  const server = new McpServer(SERVER_INFO, {
    // Keys plus array items; the largest valid get_games input is 55
    maxToolInputElements: 64,
    // The tool list never changes, so clients have no reason to hold a stream open for updates
    capabilities: { tools: { listChanged: false } },
    instructions: SERVER_INSTRUCTIONS,
    // One span per MCP request, with no arguments or results. Records nothing until an
    // exporter is registered (hosted only, see tracing-setup.ts)
    openTelemetry: true,
    // Client cache hints for 2026-07-28 clients; 2025-era replies are unchanged. tools/call is not
    // cacheable in the protocol, so live scores are never kept by a client
    cacheHints: {
      'tools/list': { ttlMs: LIST_CACHE_HINT_MS, cacheScope: 'public' },
      'server/discover': { ttlMs: LIST_CACHE_HINT_MS, cacheScope: 'public' },
      'resources/read': { ttlMs: APP_VIEW_CACHE_HINT_MS, cacheScope: 'public' },
    },
  });

  // Registration order is the tools/list order
  registerTool(server, searchLeaguesTool, searchLeagues);
  // Games, standings and the next game also draw as a card in hosts with MCP Apps support
  registerTool(server, getGamesTool, getGames, {
    resourceUri: APP_URI,
    meta: async ({ games }) => ({ [LOGOS_META_KEY]: await teamLogos(games) }),
  });
  registerTool(server, getStandingsTool, getStandings, { resourceUri: APP_URI });
  registerTool(server, findNextGameTool, findNextGame, {
    resourceUri: APP_URI,
    meta: async ({ game }) => ({ [LOGOS_META_KEY]: await teamLogos(game ? [game] : []) }),
  });
  registerAppView(server);

  return server;
}

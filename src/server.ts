/**
 * Shared MCP server factory — used by both stdio and Streamable HTTP entries.
 */

import { McpServer } from '@modelcontextprotocol/server';
import {
  findNextGameTool,
  getGamesTool,
  getStandingsTool,
  LOGOS_META_KEY,
  searchLeaguesTool,
} from './contract/index.js';
import {
  findNextGame,
  getGames,
  getStandings,
  searchLeagues,
  teamLogos,
} from './services/index.js';
import { registerTool } from './tools/helpers.js';
import { APP_URI, registerAppView } from './ui/resource.js';

export const SERVER_INFO = {
  name: 'northscore-mcp',
  title: 'Northscore',
  version: '0.0.1',
} as const;

export function createServer(): McpServer {
  const server = new McpServer(SERVER_INFO, {
    // Keys plus array items; the largest valid get_games input is 55
    maxToolInputElements: 64,
    // The tool list never changes, so clients have no reason to hold a stream open for updates
    capabilities: { tools: { listChanged: false } },
    instructions:
      'Current Canadian sports data (this season, not a historical archive): games, live scores, ' +
      'results and standings for CEBL, CFL, CPL, ' +
      'HoopQueens, NSL, MWBA, NPL, CHL, CJHL, PSL, U SPORTS and CCAA colleges. ' +
      'Tools take canonical entity ids (e.g. "cebl", "chl_ohl", "usports_wbb_carleton"), not ' +
      'names: search_leagues turns a name into ids. Results marked "partial" are missing the ' +
      'leagues listed in "failed_leagues". Every result links to northscore.ca where known.',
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

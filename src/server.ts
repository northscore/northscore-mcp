/**
 * Shared MCP server factory — used by both stdio and Streamable HTTP entries.
 */

import { McpServer } from '@modelcontextprotocol/server';
import { registerFindNextGameTool } from './tools/find-next-game.js';
import { registerGetGamesTool } from './tools/games.js';
import { registerSearchLeaguesTool } from './tools/search-leagues.js';
import { registerGetStandingsTool } from './tools/standings.js';

export const SERVER_INFO = {
  name: 'northscore-mcp',
  title: 'Northscore',
  version: '0.0.1',
} as const;

export function createServer(): McpServer {
  const server = new McpServer(SERVER_INFO, {
    // Every tool takes a handful of scalar args — reject oversized payloads early
    maxToolInputElements: 50,
    instructions:
      'Canadian sports data: games, live scores, results and standings for CEBL, CFL, CPL, ' +
      'HoopQueens, NSL, MWBA, NPL, CHL, CJHL, PSL, U SPORTS and CCAA colleges. ' +
      'Tools take canonical entity ids (e.g. "cebl", "chl_ohl", "usports_wbb_carleton"), not ' +
      'names: search_leagues turns a name into ids. Results marked "partial" are missing the ' +
      'leagues listed in "failed_leagues". Every result links to northscore.ca where known.',
  });

  // Registration order is the tools/list order
  registerSearchLeaguesTool(server);
  registerGetGamesTool(server);
  registerGetStandingsTool(server);
  registerFindNextGameTool(server);

  return server;
}

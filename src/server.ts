/**
 * Shared MCP server factory — used by both stdio and Streamable HTTP entries.
 */

import { McpServer } from '@modelcontextprotocol/server';
import {
  findNextGameTool,
  getGamesTool,
  getStandingsTool,
  searchLeaguesTool,
} from './contract/index.js';
import { findNextGame, getGames, getStandings, searchLeagues } from './services/index.js';
import { registerTool } from './tools/helpers.js';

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
  registerTool(server, getGamesTool, getGames);
  registerTool(server, getStandingsTool, getStandings);
  registerTool(server, findNextGameTool, findNextGame);

  return server;
}

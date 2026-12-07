import type { McpServer } from '@modelcontextprotocol/server';
import { getGames as contract } from '../contract/index.js';
import { findGames } from '../services/index.js';
import { errorResult, successResult } from './helpers.js';
import { gamesText } from './text.js';

export function registerGetGamesTool(server: McpServer): void {
  const { name, ...config } = contract;
  server.registerTool(name, config, async (input) => {
    try {
      const output = await findGames(input);
      return successResult(gamesText(output), output);
    } catch (error) {
      return errorResult(error);
    }
  });
}

import type { McpServer } from '@modelcontextprotocol/server';
import { getGames as contract } from '../contract/index.js';
import { findGames } from '../services/index.js';
import { errorResult, successResult } from './helpers.js';

export function registerGetGamesTool(server: McpServer): void {
  const { name, ...config } = contract;
  server.registerTool(name, config, async (input) => {
    try {
      const output = await findGames(input);
      return successResult(output);
    } catch (error) {
      return errorResult(error);
    }
  });
}

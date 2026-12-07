import type { McpServer } from '@modelcontextprotocol/server';
import { searchLeagues as contract } from '../contract/index.js';
import { searchLeagues } from '../services/index.js';
import { errorResult, successResult } from './helpers.js';

export function registerSearchLeaguesTool(server: McpServer): void {
  const { name, ...config } = contract;
  server.registerTool(name, config, async (input) => {
    try {
      const output = await searchLeagues(input);
      return successResult(output);
    } catch (error) {
      return errorResult(error);
    }
  });
}

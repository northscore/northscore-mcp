import type { McpServer } from '@modelcontextprotocol/server';
import { getStandings as contract } from '../contract/index.js';
import { getStandings } from '../services/index.js';
import { errorResult, successResult } from './helpers.js';

export function registerGetStandingsTool(server: McpServer): void {
  const { name, ...config } = contract;
  server.registerTool(name, config, async (input) => {
    try {
      const output = await getStandings(input);
      return successResult(output);
    } catch (error) {
      return errorResult(error);
    }
  });
}

import type { McpServer } from '@modelcontextprotocol/server';
import { getStandings as contract } from '../contract/index.js';
import { getStandings } from '../services/index.js';
import { errorResult, successResult } from './helpers.js';
import { standingsText } from './text.js';

export function registerGetStandingsTool(server: McpServer): void {
  const { name, ...config } = contract;
  server.registerTool(name, config, async (input) => {
    try {
      const output = await getStandings(input);
      return successResult(standingsText(output), output);
    } catch (error) {
      return errorResult(error);
    }
  });
}

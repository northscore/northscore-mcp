import type { McpServer } from '@modelcontextprotocol/server';
import { findNextGame as contract } from '../contract/index.js';
import { findNextGame } from '../services/index.js';
import { errorResult, successResult } from './helpers.js';

export function registerFindNextGameTool(server: McpServer): void {
  const { name, ...config } = contract;
  server.registerTool(name, config, async (input) => {
    try {
      const output = await findNextGame(input);
      return successResult(output);
    } catch (error) {
      return errorResult(error);
    }
  });
}

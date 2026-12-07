import type { McpServer } from '@modelcontextprotocol/server';
import { DEFAULT_TIMEZONE, findNextGame as contract } from '../contract/index.js';
import { findNextGame } from '../services/index.js';
import { errorResult, successResult } from './helpers.js';
import { nextGameText } from './text.js';

export function registerFindNextGameTool(server: McpServer): void {
  const { name, ...config } = contract;
  server.registerTool(name, config, async (input) => {
    try {
      const output = await findNextGame(input);
      return successResult(nextGameText(output, input.timezone ?? DEFAULT_TIMEZONE), output);
    } catch (error) {
      return errorResult(error);
    }
  });
}

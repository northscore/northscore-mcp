#!/usr/bin/env node
/**
 * Local entry point: the server over stdio, for clients like Claude Desktop.
 * The hosted server is `src/handler.ts`, deployed through `api/`.
 */

import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { config, validateConfig } from './config/env.js';
import { errorMessage } from './errors.js';
import { logger } from './logger.js';
import { createServer } from './server.js';

try {
  validateConfig();
  if (!config.supabaseUrl) {
    logger.warn('SUPABASE_URL is not set: search_leagues is off and results have no page links');
  }
  // serveStdio negotiates the protocol era (2025-11-25 or 2026-07-28) per connection
  serveStdio(createServer, {
    onerror: (error) => logger.error('stdio error', { error: error.message }),
  });
  logger.info('northscore-mcp running on stdio', { apiBaseUrl: config.apiBaseUrl });
} catch (error) {
  logger.error('Server error', { error: errorMessage(error) });
  process.exit(1);
}

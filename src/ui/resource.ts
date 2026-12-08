/**
 * The MCP Apps view: one self-contained page that draws games and standings.
 * Hosts without MCP Apps support ignore it and use the tool's data as before.
 */

import { RESOURCE_MIME_TYPE, registerAppResource } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/server';
import { SITE_URL } from '../constants/index.js';
import { APP_HTML } from './app-html.generated.js';

/** Hosts cache a view by its URI: bump the version when a change must not mix with old copies. */
export const APP_URI = 'ui://northscore/v1/app.html';

/** Result `_meta` key for team logo URLs by entity id: for the view, not the model. */
export const LOGOS_META_KEY = 'ca.northscore/logos';

export function registerAppView(server: McpServer): void {
  registerAppResource(
    server,
    'Northscore scores and standings',
    APP_URI,
    { description: 'Interactive card for games and standings', mimeType: RESOURCE_MIME_TYPE },
    () => ({
      contents: [
        {
          uri: APP_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: APP_HTML,
          // The page loads nothing but team logos, and makes no network calls of its own
          _meta: { ui: { prefersBorder: true, csp: { resourceDomains: [SITE_URL] } } },
        },
      ],
    }),
  );
}

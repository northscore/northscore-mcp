/**
 * The MCP Apps view: one self-contained page that draws games and standings.
 * Hosts without MCP Apps support ignore it and use the tool's data as before.
 */

import { RESOURCE_MIME_TYPE, registerAppResource } from '@modelcontextprotocol/ext-apps/server';
import type { McpServer } from '@modelcontextprotocol/server';
import { APP_VIEW_CACHE_HINT_MS, SITE_URL } from '../constants/index.js';
import { APP_HTML } from './app-html.generated.js';

/** Hosts cache a view by its URI: bump the version when a change must not mix with old copies. */
export const APP_URI = 'ui://northscore/v1/app.html';

/** What the card already shows the user, said to the model in hosts that pass it on. */
export const CARD_DESCRIPTION =
  'A card that shows the user the games or the standings table from this result, with scores, ' +
  'times and links. A long games list starts with the first five and opens in full on request.';

export function registerAppView(server: McpServer): void {
  const config = {
    description: 'Interactive card for games and standings',
    mimeType: RESOURCE_MIME_TYPE,
    // Set on this resource, not server-wide, so a resource added later does not inherit a day
    cacheHint: { ttlMs: APP_VIEW_CACHE_HINT_MS, cacheScope: 'public' as const },
  };
  registerAppResource(server, 'Northscore scores and standings', APP_URI, config, () => ({
    contents: [
      {
        uri: APP_URI,
        mimeType: RESOURCE_MIME_TYPE,
        text: APP_HTML,
        _meta: {
          // The page loads nothing but team logos, and makes no network calls of its own
          ui: { prefersBorder: true, csp: { resourceDomains: [SITE_URL] } },
          // ChatGPT gives this to the model when the card loads, so it does not repeat the card
          'openai/widgetDescription': CARD_DESCRIPTION,
        },
      },
    ],
  }));
}

export const API_TIMEOUT_MS = 30_000;
/** Games calls can wait on slow upstream leagues; fail sooner than the default. */
export const GAMES_TIMEOUT_MS = 15_000;
/** How long a games answer is reused: short, because live scores must be current. */
export const GAMES_CACHE_SECONDS = 30;
/** Standings only change when a game ends. */
export const STANDINGS_CACHE_SECONDS = 300;
/** Safety net only: serialized structured output above this is refused, never cut. */
export const CHARACTER_LIMIT = 500_000;
export const SITE_URL = 'https://northscore.ca';
/** Tool descriptions change with releases; a change reaches clients within an hour. */
export const LIST_CACHE_HINT_MS = 60 * 60 * 1000;
/** The app view's URI is versioned and bumped on a breaking change, so its content can be kept a day. */
export const APP_VIEW_CACHE_HINT_MS = 24 * 60 * 60 * 1000;
/** Server version, shared by `SERVER_INFO` and the client header (kept here so the API client need not import the server). A test keeps it equal to package.json and server.json. */
export const SERVER_VERSION = '1.0.1';
/** Header naming this server to the Northscore API on every call to it. */
export const CLIENT_HEADER = 'X-Northscore-Client';
export const CLIENT_ID = `mcp/${SERVER_VERSION}`;

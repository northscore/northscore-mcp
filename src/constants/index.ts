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

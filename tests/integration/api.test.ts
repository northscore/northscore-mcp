/**
 * Integration smoke test against a running Northscore API (and the entity
 * directory when SUPABASE_URL is set). Manual, not part of `pnpm test`:
 *
 *   NORTHSCORE_STATS_API_KEY=<key> NORTHSCORE_API_BASE_URL=http://localhost:8080/api/v1 \
 *     pnpm test:integration
 *
 * Needs the API that serves GET /games. Upstream outages (5xx) are reported as
 * skips, since they say nothing about this code; anything else fails the run.
 */

import { LEAGUES } from '../../src/constants/leagues.js';
import { fetchEnvelope, NorthscoreApiClientError } from '../../src/services/api/client.js';
import { isDirectoryConfigured } from '../../src/services/entities.js';
import { getGames, findNextGame, getStandings, searchLeagues } from '../../src/services/index.js';

let passed = 0;
let failed = 0;
let skipped = 0;

async function check(name: string, fn: () => Promise<string>): Promise<void> {
  try {
    console.info(`PASS ${name}: ${await fn()}`);
    passed++;
  } catch (error) {
    if (error instanceof NorthscoreApiClientError && error.statusCode >= 500) {
      console.info(`SKIP ${name}: upstream unavailable (${error.statusCode})`);
      skipped++;
      return;
    }
    console.error(`FAIL ${name}: ${error instanceof Error ? error.message : String(error)}`);
    failed++;
  }
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

// Every league id in the constants table must be accepted by GET /games (422 = unknown id)
const leagueIds = [...LEAGUES.keys()];
for (let i = 0; i < leagueIds.length; i += 15) {
  const batch = leagueIds.slice(i, i + 15);
  await check(`games accepts ${batch[0]}..${batch.at(-1)}`, async () => {
    const { data } = await fetchEnvelope<unknown[]>(
      '/games',
      { league_ids: batch, limit: 1 },
      { cacheSeconds: 30 },
    );
    return `${data.length} game`;
  });
}

// Standings: one league per family and per response shape
const standingsLeagues = [
  'cfl', // keyed EAST/WEST
  'cebl', // keyed WEST/EAST
  'cpl', // TOTAL/HOME/AWAY must collapse to one table
  'hoopqueens',
  'npl',
  'nsl', // flat list
  'mwba',
  'chl_ohl', // flat list with divisions
  'cjhl_ojhl',
  'psl_ppl-mens',
  'usports_wbb', // keyed by conference
  'ocaa_mbb', // college conference
  'acac_mvb',
  'pacwest_wsoc',
  'acaa_wbb',
  'mcac_mbb',
];
for (const league_id of standingsLeagues) {
  await check(`standings ${league_id}`, async () => {
    const output = await getStandings({ league_id });
    const rows = output.tables.flatMap((table) => table.rows);
    assert(rows.length > 0, 'no rows');
    const ids = rows.map((row) => row.entity_id);
    assert(new Set(ids).size === ids.length, 'duplicate teams');
    return `${output.tables.length} table(s), ${rows.length} rows`;
  });
}

// Search, then games and next game for the team it found
await check('search carleton, games and next game', async () => {
  assert(isDirectoryConfigured(), 'SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are not set');
  const { results } = await searchLeagues({
    query: 'carleton',
    kind: 'team',
    sport: 'basketball',
    limit: 5,
  });
  const team = results.find((result) => result.entity_id === 'usports_wbb_carleton');
  assert(Boolean(team?.href), 'team or its page link missing');

  const games = await getGames({
    team_ids: ['usports_wbb_carleton'],
    status: 'all',
    limit: 5,
    order: 'desc',
    start_date: '2026-09-01',
    end_date: '2027-03-31',
  });
  assert(games.count > 0, 'no games');
  const next = await findNextGame({ team_id: 'usports_wbb_carleton' });
  return `${results.length} results, ${games.count} games, next game ${next.game?.start_time ?? 'none'}`;
});

await check('worst case: 100 games across all leagues', async () => {
  const output = await getGames({
    status: 'all',
    limit: 100,
    order: 'asc',
    start_date: '2026-12-01',
    end_date: '2027-03-01',
  });
  return `${output.count} games, ${JSON.stringify(output).length} bytes, partial=${output.partial}`;
});

console.info(`\n${passed} passed, ${failed} failed, ${skipped} skipped`);
process.exit(failed > 0 ? 1 : 0);

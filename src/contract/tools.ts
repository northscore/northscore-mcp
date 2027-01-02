import {
  findNextGameInput,
  getGamesInput,
  getStandingsInput,
  searchLeaguesInput,
} from './inputs.js';
import {
  findNextGameOutput,
  getGamesOutput,
  getStandingsOutput,
  searchLeaguesOutput,
} from './outputs.js';

/** Every tool is a read-only lookup in one fixed dataset (closed world). */
const annotations = (title: string) =>
  ({
    title,
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  }) as const;

const LEAGUES =
  'CEBL, CFL, CPL, HoopQueens, NSL, MWBA, NPL, CHL (OHL, WHL, QMJHL), CJHL, PSL, U SPORTS and ' +
  'CCAA colleges (OCAA, ACAC, PACWEST, ACAA, MCAC, RSEQ College)';

/**
 * Sent to the model once, when it connects: what the server covers, how the tools fit together,
 * and what it does not have, so the model can say so and offer what is available.
 * What is true of every tool is said here once, not in each description.
 */
export const SERVER_INSTRUCTIONS = [
  'Northscore has current Canadian sports data: schedules, live scores, results and standings ' +
    `for this season. Leagues: ${LEAGUES}.`,
  'In hosts that support it, get_games, get_standings and find_next_game also show their ' +
    'result to the user as a card.',
  'The tools take ids (e.g. "cebl", "chl_ohl", "usports_wbb_carleton"), not names: ' +
    'search_leagues turns a name into ids.',
  'Two conferences are called RSEQ. RSEQ College (ids start with "rseq") has schedules, results ' +
    'and standings, but no live scores. The U SPORTS one is the get_standings group "RSEQ" of a ' +
    '"usports" league.',
  'Not available: player stats and leaderboards, box scores, play-by-play, rosters, past ' +
    'seasons, betting odds, tickets, news, and leagues outside the list above (e.g. NHL, NBA, ' +
    'MLB). When asked for one of these, say Northscore does not have it and offer what it does ' +
    'have, e.g. standings or recent results for the same team or league.',
  'A "partial" result is missing the leagues listed in "failed_leagues": name them to the ' +
    'user. An empty result means nothing matched, not that an error happened.',
].join('\n\n');

export const searchLeaguesTool = {
  name: 'search_leagues',
  title: 'Search Leagues and Teams',
  description:
    'Use this to turn the name of a Canadian team, league or organization into the canonical ' +
    'ids (e.g. "usports_wbb_carleton") that get_games, get_standings and find_next_game ' +
    'require. Each result has its id, kind, sport, northscore.ca page link and whether it has ' +
    'games and standings. A conference inside a league (e.g. OUA) is not a result: pass it as ' +
    'the get_standings group. NPL and the CCAA national championships are not in search: use ' +
    'the league id "npl" directly. An empty result usually means Northscore does not cover ' +
    'that team or league.',
  annotations: annotations('Search Leagues and Teams'),
  inputSchema: searchLeaguesInput,
  outputSchema: searchLeaguesOutput,
} as const;

export const getGamesTool = {
  name: 'get_games',
  title: 'Get Games',
  description:
    'Use this for schedules, live scores and results, e.g. "what games are on tonight", "did ' +
    'Carleton win", "the Surge schedule". Returns one list sorted by start time: each game has ' +
    'its teams, status and start time, the score once it is live or final, and venue and ' +
    'broadcasts where known. ' +
    'Filter by sport, league_ids, organization_ids and team_ids (ids from search_leagues), ' +
    'status and date range; different filters combine with AND, values within one filter with ' +
    'OR. With no dates it returns today and the next 14 days. For recent results pass a past ' +
    'start_date and order "desc": the range then ends today or later. With no league, organization or team filter it covers every ' +
    'league except PSL. "has_more" means more games matched than "limit". ' +
    'Scores are team totals only.',
  annotations: annotations('Get Games'),
  inputSchema: getGamesInput,
  outputSchema: getGamesOutput,
} as const;

export const getStandingsTool = {
  name: 'get_standings',
  title: 'Get Standings',
  description:
    'Use this for the current standings (league table) of one league, e.g. "OHL standings", ' +
    '"who is first in the CEBL". Returns one table per conference or division where the league ' +
    'has them; rows have rank, wins, losses, played, points and league-specific stats. ' +
    'Takes a league id from search_leagues (its capabilities.standings must be true). ' +
    'Team standings only, one league per call.',
  annotations: annotations('Get Standings'),
  inputSchema: getStandingsInput,
  outputSchema: getStandingsOutput,
} as const;

export const findNextGameTool = {
  name: 'find_next_game',
  title: 'Find Next Game',
  description:
    'Use this for "when does this team play next". Returns the next scheduled game for one ' +
    'team, searching up to 365 days ahead, or game null when none is scheduled in that window. ' +
    'Takes a team id from search_leagues. A game in progress right now is not returned: use ' +
    'get_games with status "live" for that.',
  annotations: annotations('Find Next Game'),
  inputSchema: findNextGameInput,
  outputSchema: findNextGameOutput,
} as const;

/** Registration order = `tools/list` order. */
export const TOOLS = [searchLeaguesTool, getGamesTool, getStandingsTool, findNextGameTool] as const;

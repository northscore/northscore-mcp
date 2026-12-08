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
  'the CCAA college conferences (OCAA, ACAC, PACWEST, ACAA, MCAC)';

/**
 * Sent to the model once, when it connects: what the server covers, how the tools fit together,
 * and what it does not have, so the model can say so and offer what is available.
 */
export const SERVER_INSTRUCTIONS = [
  'Northscore has current Canadian sports data: schedules, live scores, results and standings ' +
    `for this season. Leagues: ${LEAGUES}.`,
  'How to use it: the tools take ids (e.g. "cebl", "chl_ohl", "usports_wbb_carleton"), not ' +
    'names. Call search_leagues first to turn a team or league name into ids, then call ' +
    'get_games, get_standings or find_next_game with them.',
  'Not available: player stats and leaderboards, box scores, play-by-play, rosters, past ' +
    'seasons, betting odds, tickets, news, and leagues outside the list above (e.g. NHL, NBA, ' +
    'MLB). When a user asks for one of these, say plainly that Northscore does not provide it ' +
    'here, offer the closest thing that is available (e.g. standings or recent results for that ' +
    'team or league), and share the northscore.ca link ("href") from the results, where the ' +
    'website may have more. Never guess or fill in scores, standings or stats.',
  'A result marked "partial" is missing the leagues listed in "failed_leagues": tell the user ' +
    'which ones. An empty result means nothing matched, not that an error happened.',
].join('\n\n');

export const searchLeaguesTool = {
  name: 'search_leagues',
  title: 'Search Leagues and Teams',
  description:
    'Use this first, whenever the user names a team, league or organization: it turns the name ' +
    'into the canonical entity id (e.g. "usports_wbb_carleton") that get_games, get_standings ' +
    'and find_next_game require. Each result has its id, kind, sport, northscore.ca page link ' +
    'and whether it has games and standings. ' +
    `Covers ${LEAGUES}. ` +
    'It does not search players, games or news. A conference inside a league (e.g. OUA) is not ' +
    'a result: pass it as the get_standings group. NPL is the one league not in search: use ' +
    'the league id "npl" directly. Otherwise, no results means Northscore does not cover that ' +
    'team or league.',
  annotations: annotations('Search Leagues and Teams'),
  inputSchema: searchLeaguesInput,
  outputSchema: searchLeaguesOutput,
} as const;

export const getGamesTool = {
  name: 'get_games',
  title: 'Get Games',
  description:
    'Use this for schedules, live scores and results, e.g. "what games are on tonight", "did ' +
    'Carleton win", "the Surge schedule". Returns one list sorted by start time, each game with ' +
    'its teams, score, status, start time, venue and broadcasts. ' +
    'Filter by sport, league_ids, organization_ids and team_ids (ids from search_leagues), ' +
    'status and date range; different filters combine with AND, values within one filter with ' +
    'OR. With no dates it returns today and the next 14 days, so for results pass a past ' +
    'start_date and order "desc"; with only a past end_date it returns the 14 days up to it. ' +
    'With no league, organization or team filter it covers every league except PSL. ' +
    '"partial" with "failed_leagues" means some leagues failed to load; "has_more" means more ' +
    'games matched than "limit". Dates are whole days in "timezone". ' +
    'Limits: final and live team scores only (no box scores, player stats or play-by-play), ' +
    'and this season only (not a historical archive).',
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
    'Limits: team standings only (no player leaderboards or stat leaders), current season ' +
    'only, one league per call.',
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
    'Takes a team id from search_leagues. ' +
    'Limits: one team per call, and a game in progress right now is not returned (use ' +
    'get_games with status "live" for that).',
  annotations: annotations('Find Next Game'),
  inputSchema: findNextGameInput,
  outputSchema: findNextGameOutput,
} as const;

/** Registration order = `tools/list` order. */
export const TOOLS = [searchLeaguesTool, getGamesTool, getStandingsTool, findNextGameTool] as const;

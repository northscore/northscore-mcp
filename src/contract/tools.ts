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

export const searchLeaguesTool = {
  name: 'search_leagues',
  title: 'Search Leagues and Teams',
  description:
    'Find Canadian leagues, organizations and teams by name and get their canonical entity ids ' +
    '(e.g. "usports_wbb_carleton"), sport, northscore.ca page link and what each supports. ' +
    'The ids are what get_games, get_standings and find_next_game accept. ' +
    'Covers CEBL, CFL, CPL, HoopQueens, NSL, MWBA, CHL, CJHL, PSL, U SPORTS and the college ' +
    'conferences OCAA, ACAC, PACWEST, ACAA and MCAC. A conference inside a league (e.g. OUA) is ' +
    'not a result: pass it as the get_standings group.',
  annotations: annotations('Search Leagues and Teams'),
  inputSchema: searchLeaguesInput,
  outputSchema: searchLeaguesOutput,
} as const;

export const getGamesTool = {
  name: 'get_games',
  title: 'Get Games',
  description:
    'Schedules, live scores and recent results (current data, not a historical archive) as one ' +
    'list sorted by start time. Filter by sport, ' +
    'league_ids, organization_ids, team_ids (all from search_leagues), status and date range; ' +
    'different filters combine with AND, values within one filter with OR. With no dates it ' +
    'returns today and the next 14 days, so pass a past start_date (and order "desc") for ' +
    'results; with only a past end_date it returns the 14 days up to it. With no league, organization or team filter it covers every league except PSL. ' +
    '"partial" with "failed_leagues" means some leagues failed to load; "has_more" means more ' +
    'games matched than "limit". Dates are whole days in "timezone".',
  annotations: annotations('Get Games'),
  inputSchema: getGamesInput,
  outputSchema: getGamesOutput,
} as const;

export const getStandingsTool = {
  name: 'get_standings',
  title: 'Get Standings',
  description:
    'Current-season standings for one league, one table per conference or division where the league ' +
    'has them. Takes a league id from search_leagues (capabilities.standings must be true). ' +
    'Rows have rank, wins, losses, played, points and league-specific stats.',
  annotations: annotations('Get Standings'),
  inputSchema: getStandingsInput,
  outputSchema: getStandingsOutput,
} as const;

export const findNextGameTool = {
  name: 'find_next_game',
  title: 'Find Next Game',
  description:
    'The next upcoming scheduled game for one team, searching up to 365 days ahead. Takes a team id from ' +
    'search_leagues. A game that is in progress right now is not returned (use get_games with ' +
    'status "live"). Returns game null when none is scheduled in the window.',
  annotations: annotations('Find Next Game'),
  inputSchema: findNextGameInput,
  outputSchema: findNextGameOutput,
} as const;

/** Registration order = `tools/list` order. */
export const TOOLS = [searchLeaguesTool, getGamesTool, getStandingsTool, findNextGameTool] as const;

/**
 * Short readable summaries used as the text fallback next to structuredContent.
 * Clients that read structuredContent ignore these; others rely on them.
 */

import type {
  FindNextGameOutput,
  Game,
  GetGamesOutput,
  GetStandingsOutput,
  SearchLeaguesOutput,
} from '../contract/index.js';

function when(game: Game, timezone: string): string {
  if (!game.start_time) return 'time TBD';
  const date = new Date(game.start_time);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    dateStyle: 'medium',
    ...(!game.time_tbd && { timeStyle: 'short' }),
  }).format(date);
}

function side(team: Game['home']): string {
  return team.score === undefined ? team.name : `${team.name} ${team.score}`;
}

export function gameLine(game: Game, timezone: string): string {
  const status = game.status_text ?? game.state;
  return `${when(game, timezone)}: ${side(game.away)} at ${side(game.home)} (${status}, ${game.league_entity_id})`;
}

function partialNote(output: { partial: boolean; failed_leagues: string[] }): string {
  return output.partial
    ? ` Partial result: ${output.failed_leagues.join(', ')} failed to load; retry for the full list.`
    : '';
}

export function gamesText(output: GetGamesOutput): string {
  const header = `${output.count} games, ${output.start_date} to ${output.end_date} (${output.timezone}).${
    output.has_more ? ' More games matched; narrow the filters or dates.' : ''
  }${partialNote(output)}`;
  return [header, ...output.games.map((game) => gameLine(game, output.timezone))].join('\n');
}

export function nextGameText(output: FindNextGameOutput, timezone: string): string {
  if (!output.game) {
    return `No scheduled game for ${output.team_id} through ${output.searched_until}. If the id is unsure, check it with search_leagues.${partialNote(output)}`;
  }
  return `${gameLine(output.game, timezone)}${partialNote(output)}`;
}

export function standingsText(output: GetStandingsOutput): string {
  const lines = [`${output.league.name ?? output.league.entity_id} standings`];
  for (const table of output.tables) {
    if (table.title) lines.push(`${table.title}:`);
    for (const row of table.rows) {
      const points = row.points === null ? '' : `, ${row.points} pts`;
      lines.push(`${row.rank}. ${row.name} ${row.wins}-${row.losses}${points}`);
    }
  }
  return lines.join('\n');
}

export function searchText(output: SearchLeaguesOutput): string {
  if (output.count === 0) return `No leagues or teams match "${output.query}".`;
  return output.results
    .map(
      (result) => `${result.entity_id} | ${result.name} | ${result.kind} | ${result.sport ?? '-'}`,
    )
    .join('\n');
}

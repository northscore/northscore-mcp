import type { GetStandingsOutput, StandingsRow } from '../../src/contract/outputs.js';
import { brandFooter } from './brand.js';
import { badge, h, link, type OpenLink } from './dom.js';

export interface StandingsView {
  open: OpenLink;
  /** Index of the conference or division on screen */
  table: number;
  onTable: (index: number) => void;
}

interface Column {
  label: string;
  title: string;
  value: (row: StandingsRow) => string | number;
}

const dash = (value: number | string | null | undefined) => value ?? '–';

/** First stat present under any of these names. */
function stat(row: StandingsRow, keys: string[]): number | string | null {
  for (const key of keys) {
    const value = row.stats[key];
    if (value !== null && value !== undefined) return value;
  }
  return null;
}

const TIES = ['ties', 'drawn', 'draws'];
const OVERTIME = ['overtime_losses'];
const PERCENT = ['win_percentage', 'winning_percentage', 'percentage'];

/** The few columns every fan reads first; the full table is one tap away on northscore.ca. */
function columnsFor(rows: StandingsRow[]): Column[] {
  const has = (keys: string[]) => rows.some((row) => stat(row, keys) !== null);
  const columns: Column[] = [
    { label: 'GP', title: 'Games played', value: (row) => dash(row.played) },
    { label: 'W', title: 'Wins', value: (row) => row.wins },
    { label: 'L', title: 'Losses', value: (row) => row.losses },
  ];
  if (has(OVERTIME)) {
    columns.push({
      label: 'OTL',
      title: 'Overtime losses',
      value: (row) => dash(stat(row, OVERTIME)),
    });
  } else if (has(TIES)) {
    columns.push({ label: 'T', title: 'Ties', value: (row) => dash(stat(row, TIES)) });
  }
  if (rows.some((row) => row.points !== null)) {
    columns.push({ label: 'PTS', title: 'Points', value: (row) => dash(row.points) });
  } else if (has(PERCENT)) {
    columns.push({
      label: 'PCT',
      title: 'Winning percentage',
      value: (row) => {
        const value = stat(row, PERCENT);
        return typeof value === 'number' ? value.toFixed(3).replace(/^0/, '') : '–';
      },
    });
  }
  return columns;
}

export function renderStandings(data: GetStandingsOutput, view: StandingsView): HTMLElement {
  const { league, tables } = data;
  const title = league.name ? `${league.name} standings` : 'Standings';
  const current = tables[view.table] ?? tables[0];

  if (!current || current.rows.length === 0) {
    return h(
      'section',
      { class: 'card' },
      h('header', null, h('h1', null, title)),
      h('p', { class: 'empty' }, 'No standings yet.'),
      brandFooter(league.href, 'Open Northscore', view.open),
    );
  }

  const tabs =
    tables.length > 1 &&
    h(
      'div',
      { class: 'tabs', role: 'group', 'aria-label': 'Conference or division' },
      ...tables.map((table, index) => {
        const tab = h(
          'button',
          {
            type: 'button',
            class: 'tab',
            'aria-pressed': String(table === current),
            'data-focus': `tab-${index}`,
          },
          table.title ?? `Table ${index + 1}`,
        );
        tab.addEventListener('click', () => view.onTable(index));
        return tab;
      }),
    );

  const columns = columnsFor(current.rows);
  const head = h(
    'tr',
    null,
    h('th', { scope: 'col', class: 'rank' }, h('span', { class: 'sr' }, 'Rank')),
    h('th', { scope: 'col', class: 'club' }, 'Team'),
    ...columns.map((column) => h('th', { scope: 'col', title: column.title }, column.label)),
  );
  const body = current.rows.map((row) =>
    h(
      'tr',
      null,
      h('td', { class: 'rank' }, row.rank),
      h(
        'th',
        { scope: 'row', class: 'club' },
        link(
          row.href,
          view.open,
          { class: 'club-link' },
          badge(row.name, row.logo_url, row.abbreviation),
          h('span', { class: 'name' }, row.short_name ?? row.name),
        ),
      ),
      ...columns.map((column, index) =>
        h('td', { class: index === columns.length - 1 ? 'key' : undefined }, column.value(row)),
      ),
    ),
  );

  return h(
    'section',
    { class: 'card' },
    h('header', null, h('h1', null, title)),
    tabs,
    h('table', null, h('thead', null, head), h('tbody', null, ...body)),
    brandFooter(league.href, 'Full standings on Northscore', view.open),
  );
}

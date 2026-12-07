/**
 * Normalizers for Northscore API responses.
 */

import type { GenericStandings, StandingsData } from '../../types/index.js';

export interface StandingsTable {
  /** Conference, division or group; null when the league has a single table */
  title: string | null;
  rows: GenericStandings[];
}

/** Keys that hold the full table; HOME/AWAY repeat the same teams as splits. */
const OVERALL_KEYS = ['OVERALL', 'TOTAL'];
const SPLIT_KEYS = ['HOME', 'AWAY'];

function groupBy(rows: GenericStandings[], key: (row: GenericStandings) => string | null) {
  const tables = new Map<string | null, GenericStandings[]>();
  for (const row of rows) {
    const title = key(row);
    tables.set(title, [...(tables.get(title) ?? []), row]);
  }
  return [...tables].map(([title, group]): StandingsTable => ({ title, rows: group }));
}

/**
 * Turn any standings payload into titled tables.
 * - A keyed object with an OVERALL/TOTAL key is one table (HOME/AWAY dropped).
 * - Any other keyed object is one table per key (conference or division).
 * - A flat list is split by `division` when rows carry one.
 */
export function normalizeStandings(data: StandingsData): StandingsTable[] {
  if (Array.isArray(data)) return groupBy(data, (row) => row.division ?? null);

  const overall = OVERALL_KEYS.find((key) => data[key]);
  if (overall) return [{ title: null, rows: data[overall] ?? [] }];

  return Object.entries(data)
    .filter(([key]) => !SPLIT_KEYS.includes(key))
    .map(([title, rows]) => ({ title, rows }));
}

import { describe, expect, it } from 'vitest';
import { normalizeStandings } from '@/services/api/normalizers.js';
import { apiStanding } from '../support/fixtures.js';

describe('normalizeStandings', () => {
  it('keeps one table for CPL and drops the HOME/AWAY duplicates', () => {
    const teams = [apiStanding('Cavalry', 1), apiStanding('Forge', 2)];
    const tables = normalizeStandings({ TOTAL: teams, HOME: teams, AWAY: teams });
    expect(tables).toHaveLength(1);
    expect(tables[0]?.title).toBeNull();
    expect(tables[0]?.rows).toHaveLength(2);
  });

  it('keeps OVERALL as the single table', () => {
    const tables = normalizeStandings({ OVERALL: [apiStanding('Mohawk', 1)] });
    expect(tables).toEqual([{ title: null, rows: [apiStanding('Mohawk', 1)] }]);
  });

  it('makes one titled table per key for conferences and divisions', () => {
    const tables = normalizeStandings({
      AUS: [apiStanding('UNB', 1)],
      OUA: [apiStanding('Carleton', 1)],
    });
    expect(tables.map((table) => table.title)).toEqual(['AUS', 'OUA']);
  });

  it('splits a flat list by division, in order of first appearance', () => {
    const tables = normalizeStandings([
      apiStanding('Barrie', 1, { division: 'East' }),
      apiStanding('London', 2, { division: 'West' }),
      apiStanding('Ottawa', 3, { division: 'East' }),
    ]);
    expect(tables.map((table) => [table.title, table.rows.length])).toEqual([
      ['East', 2],
      ['West', 1],
    ]);
  });

  it('returns one untitled table for a flat list without divisions', () => {
    const tables = normalizeStandings([apiStanding('Roses', 1), apiStanding('Wave', 2)]);
    expect(tables).toEqual([
      { title: null, rows: [apiStanding('Roses', 1), apiStanding('Wave', 2)] },
    ]);
  });
});

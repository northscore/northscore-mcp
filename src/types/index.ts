/**
 * Centralized type exports.
 *
 * Domain types are aliased from src/types/generated.ts, which `pnpm gen:types`
 * produces. Do not hand-edit generated.ts: regenerate it when the API changes.
 */

import type { components } from './generated.js';

export type ApiGame = components['schemas']['Game'];
export type GenericStandings = components['schemas']['GenericStandings'];

/** Standings payload: one flat list, or lists keyed by group (`OUA`, `TOTAL`, `EAST`). */
export type StandingsData = GenericStandings[] | Record<string, GenericStandings[]>;

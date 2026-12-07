import { z } from 'zod';
import { MAX_DATE, MIN_DATE, isTimezone } from './dates.js';

export const SPORTS = [
  'basketball',
  'football',
  'soccer',
  'ice_hockey',
  'volleyball',
  'rugby',
  'field_hockey',
] as const;

export type Sport = (typeof SPORTS)[number];

export const ENTITY_KINDS = ['organization', 'league', 'team'] as const;

export type EntityKind = (typeof ENTITY_KINDS)[number];

export const GAME_STATES = [
  'scheduled',
  'live',
  'final',
  'postponed',
  'cancelled',
  'unknown',
] as const;

/** Canonical entity id such as `usports_wbb_carleton`; same rule as the API. */
export const ENTITY_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

export const entityIdSchema = z
  .string()
  .regex(ENTITY_ID_PATTERN, 'Use a canonical entity id from search_leagues')
  .max(80);

/** A calendar day the API can do arithmetic on; it fails on years near 9999. */
export const dateSchema = z.iso
  .date()
  .refine(
    (date) => date >= MIN_DATE && date <= MAX_DATE,
    `Use a date from ${MIN_DATE} to ${MAX_DATE}`,
  );

export const timezoneSchema = z
  .string()
  .max(64)
  .refine(isTimezone, 'Unknown IANA timezone, e.g. America/Toronto');

export const sportSchema = z.enum(SPORTS);

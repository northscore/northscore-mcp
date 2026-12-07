/**
 * Entity directory (organizations, leagues, teams) in the public Supabase
 * project, read through PostgREST with the publishable key. Read-only: the
 * `search_entities` function and selects on `entities` (active rows are public).
 *
 * Page links are an extra: when the directory is unreachable or unset, lookups
 * return nothing and the tools still answer, with `href: null`.
 */

import { config } from '../config/env.js';
import { SITE_URL } from '../constants/index.js';
import { ENTITY_KINDS, type Sport } from '../contract/index.js';
import { z } from 'zod';
import { logger } from '../logger.js';

export type EntityKind = (typeof ENTITY_KINDS)[number];

export interface EntityInfo {
  id: string;
  name: string;
  kind: EntityKind;
  sport: string | null;
  parentId: string | null;
  /** Absolute northscore.ca URL */
  href: string | null;
  logoUrl: string | null;
}

export interface SearchHit extends EntityInfo {
  rank: number;
}

const rowFields = {
  id: z.string(),
  name: z.string(),
  sport: z.string().nullable(),
  href: z.string().nullable(),
  logo: z.string().nullable(),
};

const entityRowsSchema = z.array(
  z.object({ ...rowFields, entity_type: z.string(), parent_id: z.string().nullable() }),
);

const searchRowsSchema = z.array(z.object({ ...rowFields, kind: z.string(), rank: z.number() }));

const REQUEST_TIMEOUT_MS = 3_000;
const CACHE_TTL_MS = 15 * 60_000;
const LOOKUP_CHUNK_SIZE = 100;
const ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/;

/** Misses are cached too (`null`): `npl` and the CCAA nationals have no entity row. */
const cache = new Map<string, { info: EntityInfo | null; expiresAt: number }>();

export function clearEntityCache(): void {
  cache.clear();
}

export function isDirectoryConfigured(): boolean {
  return Boolean(config.supabaseUrl && config.supabasePublishableKey);
}

export function absoluteUrl(path: string | null): string | null {
  return path ? new URL(path, SITE_URL).href : null;
}

/** The directory says `hockey` for CHL and CJHL; the API says `ice_hockey`. */
export function normalizeSport(sport: string | null): string | null {
  return sport === 'hockey' ? 'ice_hockey' : sport;
}

function isKind(value: string): value is EntityKind {
  return (ENTITY_KINDS as readonly string[]).includes(value);
}

function toInfo(
  row: { id: string; name: string; sport: string | null; href: string | null; logo: string | null },
  kind: string,
  parentId: string | null,
): EntityInfo | null {
  if (!isKind(kind)) return null; // schools have no pages yet
  return {
    id: row.id,
    name: row.name,
    kind,
    sport: normalizeSport(row.sport),
    parentId,
    href: absoluteUrl(row.href),
    logoUrl: absoluteUrl(row.logo),
  };
}

async function request<T>(path: string, schema: z.ZodType<T>, init: RequestInit = {}): Promise<T> {
  const { supabaseUrl, supabasePublishableKey } = config;
  if (!supabaseUrl || !supabasePublishableKey)
    throw new Error('Entity directory is not configured');

  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    // Publishable keys go in `apikey` only; they are not JWTs
    headers: { apikey: supabasePublishableKey, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Entity directory returned HTTP ${response.status}`);
  return schema.parse(await response.json());
}

function fetchChunk(ids: string[]): Promise<EntityInfo[]> {
  const select = 'id,name,entity_type,sport,parent_id,href,logo';
  return request(`entities?select=${select}&id=in.(${ids.join(',')})`, entityRowsSchema).then(
    (rows) => rows.flatMap((row) => toInfo(row, row.entity_type, row.parent_id) ?? []),
  );
}

/**
 * Look up entities by id. Unknown ids are absent from the result; if the
 * directory fails, the ids it could not read are absent too (never throws).
 */
export async function lookupEntities(ids: Iterable<string>): Promise<Map<string, EntityInfo>> {
  const found = new Map<string, EntityInfo>();
  const missing: string[] = [];
  const now = Date.now();

  for (const id of new Set(ids)) {
    if (!ID_PATTERN.test(id)) continue;
    const hit = cache.get(id);
    if (hit && hit.expiresAt > now) {
      if (hit.info) found.set(id, hit.info);
    } else if (isDirectoryConfigured()) {
      missing.push(id);
    }
  }

  const chunks = Array.from({ length: Math.ceil(missing.length / LOOKUP_CHUNK_SIZE) }, (_, i) =>
    missing.slice(i * LOOKUP_CHUNK_SIZE, (i + 1) * LOOKUP_CHUNK_SIZE),
  );

  await Promise.all(
    chunks.map(async (chunk) => {
      try {
        const rows = await fetchChunk(chunk);
        const expiresAt = Date.now() + CACHE_TTL_MS;
        const infos = new Map(rows.map((info) => [info.id, info]));
        for (const id of chunk) {
          const info = infos.get(id) ?? null;
          cache.set(id, { info, expiresAt });
          if (info) found.set(id, info);
        }
      } catch (error) {
        logger.warn('Entity lookup failed; continuing without links', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }),
  );

  return found;
}

/** The directory's sport values for one API sport (`ice_hockey` is `hockey` for CHL and CJHL). */
function directorySports(sport: Sport): string[] {
  return sport === 'ice_hockey' ? ['hockey', 'ice_hockey'] : [sport];
}

export interface SearchQuery {
  query: string;
  kind?: EntityKind | undefined;
  sport?: Sport | undefined;
  limit: number;
}

/** Best matches first. Throws when the directory is unset or unreachable. */
export async function searchEntities({
  query,
  kind,
  sport,
  limit,
}: SearchQuery): Promise<SearchHit[]> {
  const sports = sport ? directorySports(sport) : [null];
  const batches = await Promise.all(
    sports.map((filterSport) =>
      request('rpc/search_entities', searchRowsSchema, {
        method: 'POST',
        body: JSON.stringify({
          search_query: query,
          filter_kind: kind ?? null,
          filter_sport: filterSport,
          limit_count: limit,
        }),
      }),
    ),
  );

  const hits = new Map<string, SearchHit>();
  for (const row of batches.flat()) {
    const info = toInfo(row, row.kind, null);
    if (info) hits.set(row.id, { ...info, rank: row.rank });
  }
  return [...hits.values()].sort((a, b) => b.rank - a.rank).slice(0, limit);
}

/**
 * Entity directory (organizations, leagues, teams) in the public Supabase
 * project, read through PostgREST with the publishable key. Read-only: the
 * `search_entities` function and selects on `entities` (active rows are public).
 *
 * Page links are an extra: when the directory is unreachable or unset, lookups
 * return nothing and the tools still answer, with `href: null`.
 */

import { SpanKind } from '@opentelemetry/api';
import { cached } from '../cache.js';
import { config } from '../config/env.js';
import { SITE_URL } from '../constants/index.js';
import { ENTITY_ID_PATTERN, ENTITY_KINDS, type EntityKind, type Sport } from '../contract/index.js';
import { z } from 'zod';
import { errorMessage } from '../errors.js';
import { logger } from '../logger.js';
import { withSpan } from '../tracing.js';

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
/** Names and links change rarely, so a search answer is reused for longer than scores. */
const SEARCH_CACHE_SECONDS = 300;
const CACHE_TTL_MS = 15 * 60_000;
const LOOKUP_CHUNK_SIZE = 100;
/** Callers can send any well-formed id, so the cache is emptied before it grows without bound. */
const CACHE_MAX_ENTRIES = 5_000;

/** Misses are cached too (`null`): the CCAA nationals, for example, have no entity row. */
const cache = new Map<string, { info: EntityInfo | null; expiresAt: number }>();

export function clearEntityCache(): void {
  cache.clear();
}

export function isDirectoryConfigured(): boolean {
  return Boolean(config.supabaseUrl && config.supabasePublishableKey);
}

/** A northscore.ca URL, or null: the directory holds site paths, and nothing else may reach a client. */
export function absoluteUrl(path: string | null): string | null {
  if (!path || !URL.canParse(path, SITE_URL)) return null;
  const url = new URL(path, SITE_URL);
  return url.origin === SITE_URL ? url.href : null;
}

/** Directory sport -> API sport, where they differ (CHL and CJHL rows say `hockey`). */
const SPORT_ALIASES: Readonly<Record<string, Sport>> = { hockey: 'ice_hockey' };

export function normalizeSport(sport: string | null): string | null {
  return sport === null ? null : (SPORT_ALIASES[sport] ?? sport);
}

const kindSchema = z.enum(ENTITY_KINDS);

function toInfo(
  row: { id: string; name: string; sport: string | null; href: string | null; logo: string | null },
  kind: string,
  parentId: string | null,
): EntityInfo | null {
  const parsedKind = kindSchema.safeParse(kind);
  if (!parsedKind.success) return null; // schools have no pages yet
  return {
    id: row.id,
    name: row.name,
    kind: parsedKind.data,
    sport: normalizeSport(row.sport),
    parentId,
    href: absoluteUrl(row.href),
    logoUrl: absoluteUrl(row.logo),
  };
}

function request<T>(path: string, schema: z.ZodType<T>, init: RequestInit = {}): Promise<T> {
  const { supabaseUrl, supabasePublishableKey } = config;
  if (!supabaseUrl || !supabasePublishableKey)
    return Promise.reject(new Error('Entity directory is not configured'));

  // The span names the table or function only: ids and search text are left out
  const target = path.split('?', 1)[0]!;
  return withSpan(`entity directory ${target}`, { kind: SpanKind.CLIENT }, async (span) => {
    const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      ...init,
      // Publishable keys go in `apikey` only; they are not JWTs
      headers: { apikey: supabasePublishableKey, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    span.setAttribute('http.response.status_code', response.status);
    if (!response.ok) throw new Error(`Entity directory returned HTTP ${response.status}`);
    return schema.parse(await response.json());
  });
}

async function fetchChunk(ids: string[]): Promise<EntityInfo[]> {
  const select = 'id,name,entity_type,sport,parent_id,href,logo';
  const rows = await request(
    `entities?select=${select}&id=in.(${ids.join(',')})`,
    entityRowsSchema,
  );
  return rows.flatMap((row) => toInfo(row, row.entity_type, row.parent_id) ?? []);
}

/**
 * Look up entities by id. Unknown ids are absent from the result; if the
 * directory fails, the ids it could not read are absent too (never throws).
 */
export async function lookupEntities(ids: Iterable<string>): Promise<Map<string, EntityInfo>> {
  const found = new Map<string, EntityInfo>();
  if (!isDirectoryConfigured()) return found;
  const missing: string[] = [];
  const now = Date.now();

  for (const id of new Set(ids)) {
    if (!ENTITY_ID_PATTERN.test(id)) continue;
    const hit = cache.get(id);
    if (hit && hit.expiresAt > now) {
      if (hit.info) found.set(id, hit.info);
    } else {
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
        if (cache.size > CACHE_MAX_ENTRIES) cache.clear();
        const expiresAt = Date.now() + CACHE_TTL_MS;
        const infos = new Map(rows.map((info) => [info.id, info]));
        for (const id of chunk) {
          const info = infos.get(id) ?? null;
          cache.set(id, { info, expiresAt });
          if (info) found.set(id, info);
        }
      } catch (error) {
        logger.warn('Entity lookup failed; continuing without links', {
          error: errorMessage(error),
        });
      }
    }),
  );

  return found;
}

/** Every directory value for one API sport: itself plus its aliases. */
function directorySports(sport: Sport): string[] {
  const aliases = Object.keys(SPORT_ALIASES).filter((alias) => SPORT_ALIASES[alias] === sport);
  return [sport, ...aliases];
}

interface SearchQuery {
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
}: SearchQuery): Promise<EntityInfo[]> {
  const sports = sport ? directorySports(sport) : [null];
  const batches = await Promise.all(
    sports.map((filterSport) => {
      const body = JSON.stringify({
        search_query: query,
        filter_kind: kind ?? null,
        filter_sport: filterSport,
        limit_count: limit,
      });
      return cached(
        `search:${body}`,
        () => request('rpc/search_entities', searchRowsSchema, { method: 'POST', body }),
        { ttlSeconds: SEARCH_CACHE_SECONDS },
      );
    }),
  );

  // One row per id (a sport and its alias can both match), best rank first
  const rows = new Map(batches.flat().map((row) => [row.id, row]));
  return [...rows.values()]
    .sort((a, b) => b.rank - a.rank)
    .flatMap((row) => toInfo(row, row.kind, null) ?? [])
    .slice(0, limit);
}

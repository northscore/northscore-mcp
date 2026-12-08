# Northscore MCP

> This file is public (checked into a public repo). Keep secrets, keys, private links and personal setup in `CLAUDE.local.md` (gitignored, loaded automatically after this file).

## Project Overview

**What this is**: A publicly-hosted **MCP App** for Canadian sports statistics, hosted on Vercel at `mcp.northscore.ca`, public with no login. One server, two faces:

- **MCP server** (tools) → works in Claude Desktop and any MCP client (stdio or HTTP).
- **MCP App** (tools + UI) → renders interactive cards in ChatGPT, Claude web, and other MCP-Apps hosts (UI is progressive enhancement; tools always work even where UI is not supported).

**Status (what the code does today)**: 4 read-only tools (`search_leagues`, `get_games`, `get_standings`, `find_next_game`) over all league families. Two entry points: stdio for local clients (`src/index.ts`) and a web-standard handler for Vercel (`src/handler.ts`, deployed through `api/`), public with no login. Games, standings and the next game also draw as an interactive card in hosts that support MCP Apps (`ui/`, one view). Types are generated from the API's OpenAPI spec. Every result carries canonical entity ids and northscore.ca links where known. On MCP SDK v2: serves both the 2026-07-28 (stateless) and 2025-era protocols.

**Still to do** (see [Target design](#target-design)): WebMCP on the website (northscore-web #251), registry and "Use with AI" page (#28), optional sign-in (#25).

**Before any MCP, MCP Apps or WebMCP work, read the current official docs first.** These move fast and no skills are kept in this repo, because local copies went stale within months. Fetch what the task needs:

- MCP spec and changelog: https://modelcontextprotocol.io/specification
- TypeScript SDK (v2): https://github.com/modelcontextprotocol/typescript-sdk and https://ts.sdk.modelcontextprotocol.io
- MCP Apps: https://modelcontextprotocol.io/extensions/apps/overview (for UI work, install the upstream skills fresh with `npx skills add modelcontextprotocol/ext-apps`, and remove them when done)
- WebMCP: https://developer.chrome.com/docs/ai/webmcp and https://github.com/webmachinelearning/webmcp
- Vercel MCP hosting: https://vercel.com/docs/mcp/deploy-mcp-servers-to-vercel
- Directory rules: https://claude.com/docs/connectors/building/review-criteria and https://developers.openai.com/apps-sdk/app-submission-guidelines

**Tech Stack**:

- TypeScript, strict mode
- MCP SDK v2: `@modelcontextprotocol/server` only (no Express, no Next.js, no `mcp-handler`)
  - stdio: `serveStdio(createServer)`; hosted: `createMcpHandler(createServer).fetch`, fresh server per request
  - Tool schemas are `z.object(...)` (raw shapes are deprecated)
  - No auth: the data is public and read-only
- Transports: **stdio** (local) + **Streamable HTTP** (hosted on Vercel)
- Zod for runtime validation
- Types generated from the live OpenAPI spec

---

## Target design

PRD: `northscore/northscore-web` → `docs/prd/NORTHSCORE_MCP.md`. One sports-data source (the Northscore API), several thin interfaces.

**Order of work**

1. API: unified games endpoint with filters (northscore-api #130, #131). Done.
2. Tools: 7 → 4 (#27). Done.
3. Hosting: Vercel (#13), with rate limiting and caching (#10). Done.
4. UI: MCP Apps cards (#16). Done.
5. WebMCP in the website repo (northscore-web #251).
6. Optional sign-in (#25), only when a per-user feature needs it.

**The 4 tools** (all read-only; each needs `title`, `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint`, an `outputSchema` and `structuredContent` plus a text fallback)

| Tool | Purpose |
|---|---|
| `search_leagues` | Find leagues and teams by name; returns canonical entity IDs, capabilities and the northscore.ca page link. This is how a model gets `team_ids`. |
| `get_games` | Schedules, live scores and results with filters (sport, leagues, organizations, teams, date range, status, limit). No cursor in v1. |
| `get_standings` | Standings for one league. |
| `find_next_game` | Next scheduled game for a team. Reuses the `get_games` service. |

**Entity IDs and links**: every organization, league and team has one canonical entity ID (for example `usports`, `usports_wbb`, `cebl_calgary`), shared by the API (`team_entity_id`, `league_entity_id` on games and standings) and the Supabase `entities` table (name, aliases, logo, `href` page link). The organization is the ID prefix. Tools take and return these IDs, never free-text names.

- `search_leagues` calls the Supabase `search_entities` function over PostgREST with the publishable key (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`). Active entities are publicly readable, so no login is needed. Without the two variables search is off and results carry no links; the other tools still work.
- The API returns no page links. The server looks them up in `entities` by ID (one batched select, cached in memory for 15 minutes) and adds the northscore.ca link to leagues, standings and search results. A league or team with no entity row (for example NPL) gets `href: null`; if the lookup fails the tools answer without links.
- Output field names follow the website's app API (`/api/app/v1/scores`: `entity_id`, `href`, `logo_url`, `partial`); failed leagues are listed as `failed_leagues`, as in the API.

**Later: `school_ids`**. No school entities exist yet (teams only hold a school name in `metadata.school`). Until they do, a school is covered by `search_leagues` returning all of its team IDs, passed together as `team_ids`. Plan is in northscore-api #130.

**Secrets**: this server is the proxy. `NORTHSCORE_STATS_API_KEY` stays in the server environment and never reaches a client.

**Access**: public, no login. The data is public and read-only. Protection, in order: a per-IP rate limit rule at the Vercel firewall (on `/mcp`), a 100 KB body limit and at most 5 messages per request in `src/handler.ts`, a short cache in the server, and tight input limits in the contract. Do not add bot challenges on `/mcp`: every MCP client is a bot. Sign-in with the existing Supabase project stays possible later (#25).

**Hosting**: a framework-less Vercel project. `api/mcp.ts` and `api/health.ts` export `{ fetch }` and call `src/handler.ts`; `vercel.json` rewrites `/mcp` and `/health` to them. stdio stays in this repo for local clients.

**Caching** (`src/cache.ts`): upstream reads go through `cached(key, load, { ttlSeconds })`, which uses Vercel's runtime cache (`getCache` from `@vercel/functions`, shared across function instances in a region; in memory under stdio and tests). Games are kept 30 seconds (live scores must be current), standings and search answers 5 minutes, all keyed by the upstream request; a partial games list is never kept. Identical calls made at the same time share one request. Entity lookups also have a 15-minute in-memory cache per instance.

**Sharing with WebMCP**: the website registers the same 4 tools through `document.modelContext`. Tool names, descriptions and Zod schemas live in `src/contract/` (imports `zod` only, a test enforces it) and are exported as `northscore-mcp/contract`; the website will install it; no third repo and no monorepo. The website's handlers call its own same-origin route, which holds the API key server-side.

---

## Local Development

The Northscore API runs locally for debugging.

```
Base URL:  http://localhost:8080/api/v1
API key:   your local API key # header: X-API-KEY (set NORTHSCORE_STATS_API_KEY in .env)
OpenAPI:   http://localhost:8080/api/v1/openapi.json
```

To curl an endpoint directly while debugging:

```bash
curl -s -H "X-API-KEY: $NORTHSCORE_STATS_API_KEY" "http://localhost:8080/api/v1/games?team_ids=cebl_calgary&status=scheduled&limit=1&end_date=2027-06-01" | jq
curl -s -H "X-API-KEY: $NORTHSCORE_STATS_API_KEY" "http://localhost:8080/api/v1/cebl/standings" | jq
```

Required env vars (`.env` — see `.env.example`):

```
NORTHSCORE_STATS_API_KEY=your_local_api_key
NORTHSCORE_API_BASE_URL=http://localhost:8080/api/v1   # prod: https://api.northscore.ca/api/v1 (default)
LOG_LEVEL=info          # debug | info | warn | error
SUPABASE_URL=https://your-project.supabase.co   # public entity directory (search + page links); set both or neither
SUPABASE_PUBLISHABLE_KEY=your_publishable_key   # publishable key only, never a service-role key
```

**Security**: the API key is server-side only. It must never appear in the public UI bundle. The browser UI calls our MCP server; our server calls the Northscore API.

### Debugging with MCP Inspector

```bash
# stdio
npx @modelcontextprotocol/inspector node dist/index.js
# Hosted handler, locally: run `pnpm dlx vercel dev` (needs a linked Vercel project), then connect the Inspector UI to
npx @modelcontextprotocol/inspector   # → http://localhost:3000/mcp
```

Docs: [Inspector](https://modelcontextprotocol.io/docs/tools/inspector) · [Debugging guide](https://modelcontextprotocol.io/docs/tools/debugging)

### Auth (optional sign-in, later — #25)

The 4 public tools need no login (see Target design). If a per-user feature is added, use the existing Supabase project as the OAuth server. Check first: the spec now prefers Client ID Metadata Documents over Dynamic Client Registration, and Supabase's OAuth server was still beta in 2026-12. Follow the MCP authorization spec (OAuth 2.1: 401 + `WWW-Authenticate` → Protected Resource Metadata → token with audience validation). Key rules: never accept tokens not issued for this server (no token passthrough), validate audience/scopes on every call, short-lived tokens, never log credentials. Context:

- https://modelcontextprotocol.io/docs/tutorials/security/authorization
- https://modelcontextprotocol.io/docs/tutorials/security/security_best_practices
- https://modelcontextprotocol.io/extensions/auth/oauth-client-credentials (machine-to-machine only — user-facing flows use the standard authorization flow)
- https://developers.openai.com/apps-sdk/guides/security-privacy

### UI design + ChatGPT submission (later phases)

- UI design: use the Northscore branding design file (internal link — ask the team).
- Submission: https://developers.openai.com/apps-sdk/app-submission-guidelines (requires demo account credentials, privacy policy, verb-based tool names, accurate metadata)

---

## Reference Docs

- **Northscore OpenAPI**: `http://localhost:8080/api/v1/openapi.json` — source of truth for routes, params, and response schemas. Filter with `jq` (it is large, ~255KB / 147 paths).
- **OpenAI Apps SDK**: https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt
- **MCP Apps overview**: https://modelcontextprotocol.io/extensions/apps/overview — fetch subpages as needed for the UI bridge (`ui/*` JSON-RPC over `postMessage`), resource registration, and `_meta.ui.resourceUri` linking.

---

## Northscore API

`StandardResponse<T>` wrapper on every endpoint: `{ success, data, error_message, message, request_id, timestamp }`. Unwrap `data`; throw on `!success`.

Response shapes vary by league: some return `T[]`, some `{ [key]: T[] }`, some single objects. Normalize to a consistent shape in the service layer (see `normalizeStandings` in `src/services/standings.ts`).

### League families (12)

League ids are canonical entity ids; the part before the first `_` is the organization. The full table is `src/constants/leagues.ts`.

| Family | League ids | Notes |
|---|---|---|
| CEBL, CFL, CPL, HoopQueens, NPL, NSL, MWBA | `cebl`, `cfl`, `cpl`, `hoopqueens`, `npl`, `nsl`, `mwba` | one league each; NPL has no entity row, so no page link |
| CHL | `chl_ohl`, `chl_whl`, `chl_qmjhl` | hockey |
| CJHL | `cjhl_{ajhl,cchl,mjhl,nojhl,ojhl,sijhl,sjhl,mhl,lhjaaaq}` | junior hockey |
| U SPORTS | `usports_{mbb,wbb,mvb,wvb,mfb,msoc,wsoc,mhky,whky}` plus `wrug`, `wfh` (games only) | standings keyed by conference |
| CCAA | `{ocaa,acac,pacwest,acaa,mcac}_{mbb,wbb,mvb,wvb,msoc,wsoc}`, plus `ccaa_*` nationals (games only) | 5 college conferences |
| PSL | `psl_{ppl,apl,bcpl,opl-1,opl-2,opl-3,opl-u20}-{mens,womens}` | 14 sub-leagues, hyphenated; only returned when named |

### Games feed

All game tools use `GET /games` (one flat list, filters ANDed, values within a filter ORed): `sport`, `league_ids` (max 15), `organization_ids` (max 10), `team_ids` (max 20), `status`, `timezone`, `start_date`/`end_date` (under 366 days, default today + 14 days), `limit` (max 100), `order`. `has_more` and `failed_leagues` sit next to `data`, so the client returns the whole envelope. Standings stay per league (`/{league path}/standings`).

---

## MCP Tools

Definitions (name, title, description, annotations, Zod input and output schemas) live in `src/contract/tools.ts`. `registerTool` in `src/tools/helpers.ts` registers each one with its service function (four lines in `src/server.ts`). Order in `tools/list` is fixed: `search_leagues`, `get_games`, `get_standings`, `find_next_game`.

| Tool | Input | Output |
|---|---|---|
| `search_leagues` | `query`, `kind?`, `sport?`, `limit` (default 10, max 25) | `results[]`: `entity_id`, `name`, `kind`, `sport`, `organization_id`, `league_entity_id`, `href`, `logo_url`, `capabilities {games, standings}` |
| `get_games` | filters above, `limit` default 20, `order` asc/desc | `games[]` (compact: ids, teams, scores, `state`, start time, venue, broadcasts), `leagues` (name + `href` by id), `count`, `has_more`, `partial`, `failed_leagues`, resolved dates |
| `get_standings` | `league_id`, `group?` (current season only) | `league`, `tables[]` (one per conference/division) with `rank`, wins, losses, `played`, `points`, `stats`, links |
| `find_next_game` | `team_id`, `from_date?`, `timezone?` | `game` or null, `searched_until`, `partial`; looks 365 days ahead, skips a game in progress or one that started over 3 hours ago |

Scope: current information (this season's schedules, live scores, results and standings), not a historical archive.

Rules: all tools are read-only (`readOnlyHint`, `destructiveHint: false`, `idempotentHint`; `openWorldHint: false`: one fixed dataset), return `structuredContent` validated against the `outputSchema` plus the same JSON, minified, as the text block, and take canonical ids only. Inputs are strict: an argument that does not exist (for example `season`) is rejected, and dates must be from 2000 to 2100. `href` and `logo_url` are always `https://northscore.ca` URLs or null. Failures come back as `isError` results with a message that says how to fix the call (422 lists the bad parameters, 429/503 say when to retry). Results above `CHARACTER_LIMIT` (500,000 characters) are refused, never cut.

Standings: `src/constants/leagues.ts` holds every league id (80), its sport and standings route. CPL `HOME`/`AWAY` splits are dropped, keyed groups (`OUA`, `EAST`) become titled tables, flat lists split by `division`. The requested league id is stamped on the output, because the API's own id on standings rows is not canonical for CHL, CJHL and PSL. No standings exist for `usports_wrug`, `usports_wfh` and the `ccaa_*` nationals.

---

## Architecture

```
/src
  /contract    - tool names, descriptions, Zod schemas (imports zod only; shared with the website later)
  /config      - env + validation
  /constants   - league table (ids, sport, standings route), timeouts, size limit
  /services
    /api       - client.ts (fetch, StandardResponse envelope, errors)
    games.ts, standings.ts, search.ts - one service per tool
    entities.ts - Supabase entity directory (search, batched lookup, cache)
  /tools       - helpers.ts: tool registration, results and error messages
  handler.ts   - hosted entry: web-standard fetch handler for /mcp and /health
  cache.ts     - short cache for upstream reads (Vercel runtime cache)
  index.ts     - local entry: stdio
  /types       - API types (generated.ts is generated from OpenAPI)
  /ui          - resource.ts registers the MCP Apps view (app-html.generated.ts is built)
/ui            - the view's source (main.ts, games.ts, standings.ts, dom.ts, styles.css)
/api           - Vercel functions (mcp.ts, health.ts): two-line wrappers around src/handler.ts
```

The `contract` folder is exported as `northscore-mcp/contract` (package `exports`). Keep SDK, env and Node imports out of it.

---

## UI (MCP Apps)

Built on the open MCP Apps standard with `@modelcontextprotocol/ext-apps` 2.x. Hosts without support ignore it; the tools answer the same either way.

- **One view, three tools.** `get_games`, `get_standings` and `find_next_game` each link to `ui://northscore/v1/app.html` through `_meta.ui.resourceUri` (a tool links to one resource, so scoreboard and schedule are the same games card). `search_leagues` has no card. The view reads the result's `structuredContent` and picks what to draw from its shape.
- **Source** is `ui/` (plain TypeScript and CSS, no framework): `main.ts` connects to the host, `games.ts` and `standings.ts` build the cards, `dom.ts` builds elements with text nodes only (never HTML strings), `brand.ts` is the footer with the Northscore mark.
- **Build**: `pnpm build:ui` bundles it into one HTML file with vite and `vite-plugin-singlefile`, then `scripts/embed-ui.mjs` writes it to `src/ui/app-html.generated.ts` (git-ignored) so the server needs no file access. `pnpm build`, `type-check` and `test` run it first; Vercel runs it as the build command.
- **Look**: the host's colours and font (its CSS variables, light and dark), so the card reads as part of the conversation. Northscore lime only as a small mark and the focus ring; red means live.
- **Games card**: away over home, score and status on the right, grouped by day in the reader's own time zone, 5 games inline then "Show all" (asks the host for fullscreen where offered).
- **Standings card**: GP, W, L and one or two key columns; a pill per conference or division.
- **Logos**: team logo URLs for games go in the result's `_meta` (`ca.northscore/logos`), which the view reads and the model does not. The resource's CSP allows images from `https://northscore.ca` only; the view makes no network calls.
- **Links** go through the host (`openLink`), to the league or team page on northscore.ca. The view only uses links and logos that are `https://northscore.ca` addresses.
- **Changing the view in a way old copies cannot handle**: bump the version in `APP_URI` (`src/ui/resource.ts`), because hosts cache a view by its URI.

Test a change in a real host before merging: a Vercel preview URL added as a custom connector in Claude, or the `basic-host` example in the ext-apps repo.

---

## Commands

```bash
pnpm install
pnpm dev          # hot reload (stdio)
pnpm build        # view, then tsc
pnpm build:ui     # bundle ui/ into src/ui/app-html.generated.ts
pnpm start        # run compiled
pnpm type-check
pnpm lint
pnpm format
pnpm test         # unit tests
NORTHSCORE_API_BASE_URL=<api url>/api/v1 pnpm gen:types    # regenerate src/types/generated.ts (default http://localhost:8080/api/v1)
# Integration smoke test against an API that serves GET /games (manual, not part of pnpm test):
NORTHSCORE_STATS_API_KEY=<local key> NORTHSCORE_API_BASE_URL=<api url>/api/v1 pnpm test:integration
```

CI: `.github/workflows/api-types-drift.yml` regenerates types from production weekly and fails on drift. `generated.ts` is in `.prettierignore` so formatting never causes false drift.

---

## Deployment

- **Vercel**, its own project in the Northscore team, linked to this repo: pushes to `main` deploy to production (`mcp.northscore.ca`), other branches get preview URLs. The build command is `pnpm build:ui` (the view); Vercel compiles `api/*.ts` itself.
- Endpoints: `POST /mcp` (Streamable HTTP, stateless) and `GET /health`.
- Environment variables (set in the Vercel project, never in the repo): `NORTHSCORE_STATS_API_KEY` (secret), `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (public values; without them search is off). `NORTHSCORE_API_BASE_URL` can be omitted (defaults to production).
- Firewall: one rate limit rule on `/mcp`, keyed by IP. Keep it generous, because Claude and ChatGPT call from shared addresses. No bot challenge on `/mcp`.
- Preview deployments are behind Vercel's deployment protection; an MCP host can only reach one with the protection bypass header, or with protection turned off for that deployment.
- The API key is server-side only and never reaches a client or a UI bundle.

# Northscore MCP

> This file is public (checked into a public repo). Keep secrets, keys, private links and personal setup in `CLAUDE.local.md` (gitignored, loaded automatically after this file).

## Project Overview

**What this is**: A publicly-hosted **MCP App** for Canadian sports statistics, deployed on Railway next to the Northscore API. One server, two faces:

- **MCP server** (tools) → works in Claude Desktop and any MCP client (stdio or HTTP).
- **MCP App** (tools + UI) → renders interactive cards in ChatGPT, Claude web, and other MCP-Apps hosts (UI is progressive enhancement; tools always work even where UI is not supported).

**Status (what the code does today)**: 7 tools across all 10 league families (CCAA covers 5 college conferences), dual transport (stdio for local clients, Streamable HTTP with JWT auth for remote), types generated from the live OpenAPI spec. Deploys to Railway (`mcp.northscore.ca`) on every push to `main`. On MCP SDK v2: serves both the 2026-07-28 (stateless) and 2025-era protocols over stdio and HTTP.

**Direction (decided 2026-12, not built yet)**: 4 tools, public with no login, hosted on Vercel. See [Target design](#target-design-in-progress). Until that work lands, the sections below describing 7 tools, JWT auth and Railway are still accurate for the code on `main`.

**Before any MCP, MCP Apps or WebMCP work, read the current official docs first.** These move fast and no skills are kept in this repo, because local copies went stale within months. Fetch what the task needs:

- MCP spec and changelog: https://modelcontextprotocol.io/specification
- TypeScript SDK (v2): https://github.com/modelcontextprotocol/typescript-sdk and https://ts.sdk.modelcontextprotocol.io
- MCP Apps: https://modelcontextprotocol.io/extensions/apps/overview (for UI work, install the upstream skills fresh with `npx skills add modelcontextprotocol/ext-apps`, and remove them when done)
- WebMCP: https://developer.chrome.com/docs/ai/webmcp and https://github.com/webmachinelearning/webmcp
- Vercel MCP hosting: https://vercel.com/docs/mcp/deploy-mcp-servers-to-vercel
- Directory rules: https://claude.com/docs/connectors/building/review-criteria and https://developers.openai.com/apps-sdk/app-submission-guidelines

**Tech Stack**:

- TypeScript, strict mode
- MCP SDK v2: `@modelcontextprotocol/server` + `/express` + `/node`
  - stdio: `serveStdio(createServer)`; HTTP: `toNodeHandler(createMcpHandler(createServer))`, fresh server per request
  - Tool schemas are `z.object(...)` (raw shapes are deprecated)
  - Auth: `requireBearerAuth` + a `jose` JWT verifier (`src/auth.ts`)
- Transports: **stdio** (local) + **Streamable HTTP** (remote/hosted)
- Zod for runtime validation
- Types generated from the live OpenAPI spec

---

## Target design (in progress)

PRD: `northscore/northscore-web` → `docs/prd/NORTHSCORE_MCP.md`. One sports-data source (the Northscore API), several thin interfaces.

**Order of work**

1. API: unified games endpoint with filters (northscore-api #130, #131). The 4 tools depend on it.
2. Tools: 7 → 4 (#27). Verify locally before anything else.
3. Hosting: Railway → Vercel (#13), with rate limiting and caching (#10).
4. UI: MCP Apps cards (#16).
5. WebMCP in the website repo (northscore-web #251).
6. Optional sign-in (#25), only when a per-user feature needs it.

**The 4 tools** (all read-only; each needs `title`, `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint`, an `outputSchema` and `structuredContent` plus a text fallback)

| Tool | Purpose |
|---|---|
| `search_leagues` | Find leagues and teams by name; returns canonical entity IDs, capabilities and the northscore.ca page link. This is how a model gets `team_ids`. |
| `get_games` | Schedules, live scores and results with filters (sport, leagues, organizations, teams, date range, status, limit). Replaces `get_games_by_date`. No cursor in v1. |
| `get_standings` | Standings for one league. |
| `find_next_game` | Next scheduled game for a team. Reuses the `get_games` service. |

Retired: `get_leaderboard`, `get_team_info`, `get_team_stats`, `get_team_roster`.

**Entity IDs and links**: every organization, league and team has one canonical entity ID (for example `usports`, `usports_wbb`, `cebl_calgary`), shared by the API (`team_entity_id`, `league_entity_id` on games and standings) and the Supabase `entities` table (name, aliases, logo, `href` page link). The organization is the ID prefix. Tools take and return these IDs, never free-text names.

- `search_leagues` calls the Supabase `search_entities` function directly with the publishable key. Active entities are publicly readable, so no login is needed.
- The API returns no page links. The server looks them up in `entities` by ID and adds the northscore.ca link to every result, so UI cards and text answers can send people to the website.
- Output field names follow the website's app API (`/api/app/v1/scores`: `entity_id`, `href`, `logo_url`, `share_url`, `partial`, `failed_sources`).

**Later: `school_ids`**. No school entities exist yet (teams only hold a school name in `metadata.school`). Until they do, a school is covered by `search_leagues` returning all of its team IDs, passed together as `team_ids`. Plan is in northscore-api #130.

**Secrets**: this server is the proxy. `NORTHSCORE_STATS_API_KEY` stays in the server environment and never reaches a client.

**Access**: public, no login. The data is public and read-only. Protection is rate limiting at the Vercel firewall, a short cache in the server, and tight input limits (#10). Do not add bot challenges on `/mcp`: every MCP client is a bot. Sign-in with the existing Supabase project stays possible later (#25).

**Hosting**: a framework-less Vercel project. The SDK's `createMcpHandler(createServer)` exposes a web-standard `fetch`, so no Express, Next.js or `mcp-handler` package is needed. stdio stays in this repo for local clients. In-memory caches do not persist between serverless instances; use Vercel's runtime cache.

**Sharing with WebMCP**: the website registers the same 4 tools through `document.modelContext`. Tool names, descriptions and Zod schemas are exported from this repo as a small dependency-free entry (Zod only) that the website installs; no third repo and no monorepo. The website's handlers call its own same-origin route, which holds the API key server-side.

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
curl -s -H "X-API-KEY: $NORTHSCORE_STATS_API_KEY" "http://localhost:8080/api/v1/aggregate/games/pro?start_date=2026-06-09&end_date=2026-06-09" | jq
curl -s -H "X-API-KEY: $NORTHSCORE_STATS_API_KEY" "http://localhost:8080/api/v1/cebl/standings" | jq
```

Required env vars (`.env` — see `.env.example`):

```
NORTHSCORE_STATS_API_KEY=your_local_api_key
NORTHSCORE_API_BASE_URL=http://localhost:8080/api/v1   # prod: https://api.northscore.ca/api/v1 (default)
MCP_ALLOWED_HOSTS=localhost,127.0.0.1   # HTTP only; prod: mcp.northscore.ca,healthcheck.railway.app
MCP_TRANSPORT=stdio       # stdio | http (Streamable HTTP)
HOST=127.0.0.1            # 0.0.0.0 when hosted
PORT=3002
NODE_ENV=development
LOG_LEVEL=info          # debug | info | warn | error
SUPABASE_JWT_SECRET=your_jwt_secret    # Required for HTTP transport only (stdio doesn't need it). Get from Supabase: Settings → API → JWT Secret
```

**Security**: the API key is server-side only. It must never appear in the public UI bundle. The browser UI calls our MCP server; our server calls the Northscore API.

### Debugging with MCP Inspector

```bash
# stdio
npx @modelcontextprotocol/inspector node dist/index.js
# Streamable HTTP: start the server (pnpm dev:http), then connect the Inspector UI to
npx @modelcontextprotocol/inspector   # → http://localhost:3002/mcp
# /mcp requires `Authorization: Bearer <Supabase JWT>` — add it in the Inspector's auth settings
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

Response shapes vary by league: some return `T[]`, some `{ [key]: T[] }`, some single objects. Normalize to a consistent shape in the service layer (see `src/services/api/normalizers.ts`).

### League families (10)

| Family | Identifier scheme | Notes |
|---|---|---|
| CEBL | `cebl` | basketball |
| CFL | `cfl` | football |
| CPL | `cpl` | soccer |
| HoopQueens | `hoopqueens` | basketball |
| NSL | `nsl` | women's soccer |
| MWBA | `mwba` | basketball; uses `/schedule` not `/games` |
| CHL | `chl_ohl`, `chl_whl`, `chl_qjmhl` | hockey; path `/chl/{league}/...` |
| U SPORTS | `usports_{mbb,wbb,mvb,wvb,mfb,msoc,wsoc,mhky,whky}` | path `/usports/{sport}/{league}/...` |
| CCAA | `{ocaa,acac,pacwest,acaa,mcac}_{mbb,wbb,mvb,wvb,msoc,wsoc}` | 5 college conferences (OCAA ON, ACAC AB, PACWEST BC, ACAA Atlantic, MCAC MB); path `/{conference}/{sport}/{league}/...` |
| PSL | `psl_{...}` | 14 sub-leagues (ppl/apl/bcpl/opl variants × mens/womens); path `/psl/{league}/...` |

### Aggregate (cross-league, date-range) — for "today / this week / range"

```
GET /aggregate/games/pro       ?start_date=&end_date=    # CFL, CPL, CEBL, CHL, HoopQueens, NSL
GET /aggregate/games/usports   ?start_date=&end_date=
GET /aggregate/games/ccaa      ?start_date=&end_date=    # all 5 CCAA conferences + nationals
```

Returns `StandardResponse<{ [league]: GenericGame[] }>`. Dates are `YYYY-MM-DD`.

---

## MCP Tools (7, current code — being replaced by the 4 in Target design)

Per-tool league enums — **do not** use one global league list. Each tool's `league_system` enum includes only families the endpoint actually supports, so unsupported leagues never appear as valid options (deterministic). Where a league legitimately lacks a tool, return a clean, actionable error.

### Coverage matrix

| Tool | CEBL | CFL | CPL | HQ | NSL | MWBA | CHL | USPORTS | CCAA | PSL |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| get_games | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| get_games_by_date | ✅ | ✅ | ✅ | ✅ | ✅ | — | ✅ | ✅ | ✅ | — |
| get_standings | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| get_leaderboard | ✅ | ✅ | ✅ | ✅ | — | — | — | ✅ | ✅ | — |
| get_team_info | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| get_team_stats | ✅ | ✅ | ✅ | ✅ | ✅ | — | ✅ | ✅ | ✅ | — |
| get_team_roster | ✅ | ✅ | ✅ | ✅ | — | ✅ | — | ✅ | ✅ | — |

### Tool definitions

1. **get_games_by_date** — cross-league games by date. Inputs: `scope` (`pro`|`usports`|`ccaa`), `preset` (`today`|`this_week`) or `start_date`+`end_date`. Backed by `/aggregate/games/{scope}`.
2. **get_games** — single-league schedule/scores. Inputs: `league_system` (all families), optional `team_name`.
3. **get_standings** — all families.
4. **get_leaderboard** — stat leaders. Enum: CEBL, CFL, CPL, HoopQueens, U SPORTS, CCAA only.
5. **get_team_info** — record/division/streak. All families.
6. **get_team_stats** — team statistics. Enum: all except MWBA, PSL.
7. **get_team_roster** — roster. Enum: all except NSL, CHL, PSL.

**Deliberately excluded** (not deterministic — only a few major leagues): box-score, play-by-play, shots, analytics, team-form, transactions, player-compare. May add later behind their own narrow enums.

---

## Architecture

```
/src
  /config      - env + validation
  /constants   - league enums, timeouts, response size limit
  /services
    /api       - client.ts (fetch + StandardResponse unwrap + errors),
                 endpoints.ts (URL builders + league parsing),
                 normalizers.ts (dict→array, single-item extraction)
    *.ts       - one service per domain (games, standings, ...)
  /tools       - one file per MCP tool (Zod schemas + registration)
  /types       - interfaces + enums (generated from OpenAPI where possible)
  /ui          - MCP App UI components (added during UI phase)
```

**Service layer**: `endpoints.ts` `parseLeagueSystem` maps every family (simple, CHL, U SPORTS, CCAA, PSL) to its API base path; team names are `encodeURIComponent`-ed in path URLs. Not yet exposed: U SPORTS `wrug`/`wfh` (API has games only, no standings) and `/aggregate/games/psl`.

---

## UI Components (3, for the App phase)

Built on the **open MCP Apps standard** (`@modelcontextprotocol/ext-apps` 2.x, which works with SDK v2): `ui://` resources served via `registerAppResource`, tools linked via `_meta.ui.resourceUri`, UI in a sandboxed iframe talking `ui/*` JSON-RPC over postMessage. ChatGPT implements this same standard — `_meta["openai/outputTemplate"]` is a compatibility alias for older apps. Use `window.openai` extras only behind feature detection. Each card is a single-file bundle (vite + `vite-plugin-singlefile`) and links to the matching northscore.ca page.

1. **Scoreboard** — games from `get_games`. Highest impact. Compact inline cards (league, teams, score/status, date and time, venue, broadcast); "Show more" expands to fullscreen.
2. **Standings table** — from `get_standings`. Inline scrollable table (Team | W | L | Pts, optional conference/division).
3. **Schedule** — upcoming games from `get_games`, with date, league and team filters.

The Leaderboard card is retired with its tool.

---

## Commands

```bash
pnpm install
pnpm dev          # hot reload (stdio)
pnpm dev:http     # hot reload (Streamable HTTP on :3002)
pnpm build        # tsc
pnpm start        # run compiled
pnpm type-check
pnpm lint
pnpm format
pnpm test         # unit tests
pnpm gen:types    # regenerate src/types/generated.ts from the OpenAPI spec
# Integration smoke test against the local API (manual, not part of pnpm test):
NORTHSCORE_STATS_API_KEY=<local key> NORTHSCORE_API_BASE_URL=http://localhost:8080/api/v1 pnpm test:integration
```

CI: `.github/workflows/api-types-drift.yml` regenerates types from production weekly and fails on drift. `generated.ts` is in `.prettierignore` so formatting never causes false drift.

---

## Deployment

Moving to Vercel (#13); see Target design. Railway below stays live until the Vercel deployment is verified.

- **Railway**, same project as the Northscore API. Calls the API over its **public URL** `https://api.northscore.ca/api/v1`.
- Built from the root `Dockerfile` (Railway auto-detects it). Service settings: `PORT=8080` (domain target port), healthcheck path `/health`, `MCP_ALLOWED_HOSTS=mcp.northscore.ca,healthcheck.railway.app`, region us-east4 (same as the API).
- Secrets (`NORTHSCORE_STATS_API_KEY`, `SUPABASE_JWT_SECRET`) live only in Railway as sealed variables — never in the repo. `NORTHSCORE_API_BASE_URL` can be omitted (defaults to prod).
- Serve over **Streamable HTTP** for remote hosts (ChatGPT/Claude web); keep **stdio** for local clients.
- UI resources served over HTTPS (public); API key server-side only.

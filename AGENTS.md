# Northscore MCP

> This file is public (checked into a public repo). Keep it to what a reader of the code may know: rules, structure and commands. Secrets, keys, private links, personal setup and the details of the Northscore API and its hosting go in `CLAUDE.local.md` (gitignored, loaded automatically after this file).

## Project Overview

A public MCP server and MCP App for Canadian sports data, live at `mcp.northscore.ca` on Vercel. No login. Users and setup steps are in [README.md](README.md).

- 4 read-only tools over all league families, plus an interactive card in hosts that support MCP Apps (UI is progressive enhancement; the tools always work).
- Two entry points: stdio for local clients (`src/index.ts`) and a web-standard handler for Vercel (`src/handler.ts`, deployed through `api/`).
- Serves both the 2026-07-28 (stateless) and the 2025-era protocols.

**Open work** is the list of [open GitHub issues](https://github.com/northscore/northscore-mcp/issues); it is not copied here.

**Read the current official docs before any MCP, MCP Apps or WebMCP work.** They move fast and no skills are kept in this repo, because local copies went stale within months.

- MCP spec: https://modelcontextprotocol.io/specification
- TypeScript SDK v2: https://github.com/modelcontextprotocol/typescript-sdk and https://ts.sdk.modelcontextprotocol.io
- MCP Apps: https://modelcontextprotocol.io/extensions/apps/overview (for UI work, install the upstream skills fresh with `npx skills add modelcontextprotocol/ext-apps`, and remove them when done)
- WebMCP: https://developer.chrome.com/docs/ai/webmcp and https://github.com/webmachinelearning/webmcp
- Vercel MCP hosting: https://vercel.com/docs/mcp/deploy-mcp-servers-to-vercel
- Directory rules: https://claude.com/docs/connectors/building/review-criteria and https://developers.openai.com/apps-sdk/app-submission-guidelines

**Stack**: TypeScript (strict), `@modelcontextprotocol/server` v2 only (no Express, no Next.js, no `mcp-handler`), Zod. Tool schemas are `z.object(...)`, never raw shapes. Stdio uses `serveStdio(createServer)`. Hosted uses `createMcpHandler(createServer).fetch` with a fresh server per request. API types come from `pnpm gen:types`.

---

## Design rules

One data source (the Northscore API), several thin interfaces.

**Entity IDs and links**: every organization, league and team has one canonical entity ID (for example `usports`, `usports_wbb`, `cebl_calgary`), shared by the API (`team_entity_id`, `league_entity_id`) and the Supabase `entities` table (name, aliases, logo, `href`). The organization is the ID prefix. Tools take and return these IDs, never free-text names.

- `search_leagues` calls the Supabase `search_entities` function over PostgREST with the publishable key (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`). Without both variables, search is off and results have no links; the other tools still work.
- The API returns no page links. The server looks them up in `entities` by ID (one batched select, cached in memory for 15 minutes) and adds northscore.ca links. A league or team with no entity row (for example the `ccaa_*` nationals) gets `href: null`. If the lookup fails, tools answer without links.
- Output field names follow the website's app API (`entity_id`, `href`, `logo_url`, `partial`). Failed leagues are listed as `failed_leagues`, as in the API.

**Secrets**: this server is the proxy. `NORTHSCORE_STATS_API_KEY` stays in the server environment and never reaches a client or the UI bundle.

**Access**: public, no login, because the data is public and read-only. Protection, in order: a rate limit in front of the server, body and batch limits in `src/handler.ts`, a short server cache, and tight input limits in the contract. Do not add bot challenges on `/mcp`: every MCP client is a bot.

**Caching** (`src/cache.ts`): upstream reads go through `cached(key, load, { ttlSeconds })`, which uses Vercel's runtime cache (shared across instances in a region; in memory under stdio and tests). Games are kept 30 seconds (live scores must be current). Standings and search answers are kept 5 minutes. Keys are the upstream request. A partial games list is never kept. Identical concurrent calls share one request.

**Client cache hints** (2026-07-28 clients only, `src/server.ts`): clients may keep the tool list and `server/discover` for 1 hour, and the app view for 24 hours because its URI is versioned (set on that resource in `src/ui/resource.ts`, so a new resource does not inherit it). Tool results are never marked cacheable.

**Tracing** (`src/tracing.ts`, `src/tracing-setup.ts`): optional, off unless `LOGFIRE_TOKEN` is set, so stdio, tests and local runs record nothing. Rules:

- Spans never hold tool arguments, results, search text, query strings, IP addresses, headers or keys. Error spans carry a fixed label (`error.type`), not a message. A test checks this.
- Do not add HTTP or `fetch` auto-instrumentation: it records URLs and client addresses.
- `@opentelemetry/api` stays on 1.9.x, the version the MCP SDK uses.

**Client header**: calls to the Northscore API (`src/services/api/client.ts`) send `X-Northscore-Client: mcp/<version>`; directory calls do not.

**Sharing with WebMCP (experimental)**: the website offers the same 4 tools to browser assistants through `document.modelContext`, a Chrome and Edge origin trial whose API still changes (northscore-web `/api/webmcp` and `WebMcpTools`). It reads the tool list from this server (`tools/list`) and forwards each call to `/mcp` from its own server, so this server stays the only copy of the names, descriptions, schemas and logic. What that means here:

- A change to a tool's name, description or input reaches the website with no release there, but it can take about 2 hours: the website keeps the list for 1 hour and its CDN for another.
- The website only offers tools marked `annotations.readOnlyHint: true`. A tool without it, or one changed to write something, is dropped there without an error.
- The website calls with no `Origin` header, one JSON-RPC request per call, protocol `2025-06-18`. Keep that path working (`tests/unit/handler.test.ts`).
- Website calls all arrive from Vercel's servers, so a per-IP rate limit sees every visitor as one. The website has its own per-visitor limit.
- Chrome's [recommended budgets](https://developer.chrome.com/docs/ai/webmcp/secure-tools) for WebMCP are 500 characters per tool description and 1.5K per tool output. `get_games` and `search_leagues` descriptions are over, and most results are larger. Nothing enforces these today.
- `src/contract/` is still exported as `northscore-mcp/contract` and imports `zod` only (a test enforces it), but the website no longer installs it.

**Later: `school_ids`**. No school entities exist yet. Until they do, `search_leagues` returns all of a school's team IDs, passed together as `team_ids`.

---

## Local Development

The Northscore API can run locally for debugging; its address, key and routes are in `CLAUDE.local.md`.

Env vars are in `.env.example`: `NORTHSCORE_STATS_API_KEY` (required), `NORTHSCORE_API_BASE_URL` (defaults to production), `LOG_LEVEL`, and `SUPABASE_URL` with `SUPABASE_PUBLISHABLE_KEY` (set both or neither; publishable key only, never a service-role key).

Debug with the MCP Inspector: `pnpm inspect` for stdio. For the hosted handler, run `pnpm dlx vercel dev` (needs a linked Vercel project) and connect the Inspector to `http://localhost:3000/mcp`. [Inspector docs](https://modelcontextprotocol.io/docs/tools/inspector).

### Optional sign-in (#25)

The public tools need no login. If a per-user feature is added, use the existing Supabase project as the OAuth server. Check first: the spec now prefers Client ID Metadata Documents over Dynamic Client Registration, and Supabase's OAuth server may still be beta. Follow the MCP authorization spec (401 with `WWW-Authenticate`, Protected Resource Metadata, token with audience validation). Never accept tokens not issued for this server, validate audience and scopes on every call, use short-lived tokens, never log credentials.

- https://modelcontextprotocol.io/docs/tutorials/security/authorization
- https://modelcontextprotocol.io/docs/tutorials/security/security_best_practices
- https://developers.openai.com/apps-sdk/guides/security-privacy

---

## Northscore API

The server reads a private API with a server-side key. Its routes, parameters and limits are in `CLAUDE.local.md`; the code that calls it is `src/services/`. What shapes the tools:

- League ids are canonical entity ids. The part before the first `_` is the organization. The full table is `src/constants/leagues.ts`.
- PSL has 14 hyphenated sub-leagues, returned only when named.
- `usports_wrug`, `usports_wfh` and the `ccaa_*` nationals have games only, no standings.
- Answer shapes vary by league, so normalize in the service layer (see `normalizeStandings` in `src/services/standings.ts`).

---

## MCP Tools

Definitions (name, title, description, annotations, Zod input and output schemas) live in `src/contract/tools.ts`. `registerTool` in `src/tools/helpers.ts` registers each one with its service function (four lines in `src/server.ts`). The order in `tools/list` is fixed: `search_leagues`, `get_games`, `get_standings`, `find_next_game`.

Scope: current information (this season's schedules, live scores, results and standings), not a historical archive.

Rules:

- Each description starts with what the tool is for ("Use this for…" or "Use this to…") and states its own limits. `SERVER_INSTRUCTIONS` (same file) says once what is true of every tool: the id rule, and what Northscore does not have (player stats, leaderboards, box scores, past seasons, other leagues), so the model can say so and offer what is available. Describe the tool. Do not add promotional text, broad triggers ("whenever the user…") or orders to call other services: the directories reject them.
- `get_standings` `group` applies to the current season only.
- All tools are read-only: `title`, `readOnlyHint`, `destructiveHint: false`, `idempotentHint`, `openWorldHint: false` (one fixed dataset).
- Each tool has an `outputSchema` and returns `structuredContent` validated against it, plus the same JSON, minified, as the text block.
- Tools take canonical ids only. Inputs are strict: an argument that does not exist (for example `season`) is rejected, and dates must be from 2000 to 2100.
- `href` and `logo_url` are always `https://northscore.ca` URLs or null.
- Failures come back as `isError` results with a message that says how to fix the call (422 lists the bad parameters, 429 and 503 say when to retry).
- Results above `CHARACTER_LIMIT` (500,000 characters) are refused, never cut.

Standings: the requested league id is stamped on the output, because the API's own id on standings rows is not canonical for CHL, CJHL and PSL. CPL `HOME`/`AWAY` splits are dropped, keyed groups (`OUA`, `EAST`) become titled tables, and flat lists split by `division`.

`find_next_game` looks 365 days ahead and skips a game in progress or one that started over 3 hours ago.

---

## Architecture

```
/src
  /contract    - tool names, descriptions, Zod schemas (imports zod only)
  /config      - env + validation
  /constants   - league table, timeouts, size limit
  /services    - one service per tool (games, standings, search), entities.ts (Supabase directory), api/client.ts
  /tools       - helpers.ts: tool registration, results, error messages
  handler.ts   - hosted entry: fetch handler for /mcp and /health
  cache.ts     - short cache for upstream reads
  tracing.ts   - span helpers; tracing-setup.ts exports them (hosted only)
  index.ts     - local entry: stdio
  /types       - API types (generated.ts is generated from OpenAPI)
  /ui          - resource.ts registers the MCP Apps view (app-html.generated.ts is built)
/ui            - the view's source (main.ts, games.ts, standings.ts, dom.ts, brand.ts, styles.css)
/api           - Vercel functions (mcp.ts, health.ts): thin wrappers around src/handler.ts
```

---

## UI (MCP Apps)

Built on the open MCP Apps standard with `@modelcontextprotocol/ext-apps` 2.x. Hosts without support ignore it.

- **One view, three tools.** `get_games`, `get_standings` and `find_next_game` link to `ui://northscore/v1/app.html` through `_meta.ui.resourceUri` (a tool links to one resource). `search_leagues` has no card. The view reads the result's `structuredContent` and picks what to draw from its shape.
- **Source** is `ui/`: plain TypeScript and CSS, no framework. `dom.ts` builds elements with text nodes only, never HTML strings.
- **Build**: `pnpm build:ui` bundles it into one HTML file (vite and `vite-plugin-singlefile`), then `scripts/embed-ui.mjs` writes `src/ui/app-html.generated.ts` (git-ignored) so the server needs no file access. `build`, `type-check` and `test` run it first; so does Vercel.
- **Look**: use the host's colours and font (its CSS variables, light and dark). Northscore lime only as a small mark and the focus ring. Red means live.
- **Logos**: team logo URLs for games go in the result's `_meta` (`ca.northscore/logos`), which the view reads and the model does not. The resource's CSP allows images from `https://northscore.ca` only. The view makes no network calls.
- **Links** go through the host (`openLink`) to northscore.ca pages. The view only uses links and logos that are `https://northscore.ca` addresses.
- **Narration**: ChatGPT shows the result data to the model as well as the card, so it tends to repeat the card in text. The resource carries `openai/widgetDescription` (what the card already shows) and `SERVER_INSTRUCTIONS` says once that results show as a card. Keep both factual: do not tell the model how to answer.
- **Breaking view changes**: bump the version in `APP_URI` (`src/ui/resource.ts`), because hosts cache a view by its URI. A client may hold a tool list that points at the old URI for up to an hour.

Test a UI change in a real host before merging: a Vercel preview URL added as a custom connector in Claude, or the `basic-host` example in the ext-apps repo. Branding design file: see `CLAUDE.local.md`.

## Keeping docs true

1. One home per fact: link to it, don't copy it. Tool definitions live in `src/contract/`, versions in `package.json`, open work in GitHub issues.
2. No numbers that move: no dependency versions, counts or build numbers in prose. Name the file that has them.
3. No dated status ("currently", "as of", ticked checkboxes, lists of open issues).
4. A change that makes a doc line wrong fixes or deletes that line in the same PR.
5. Never commit task plans or agent working notes.

---

## Commands

```bash
pnpm install
pnpm dev          # hot reload (stdio)
pnpm build        # view, then tsc
pnpm build:ui
pnpm start        # run compiled
pnpm type-check
pnpm lint
pnpm format
pnpm test         # unit tests
pnpm docs:check   # Markdown: dead paths/links, dated status, AGENTS.md size
pnpm gen:types    # regenerate src/types/generated.ts: only the API schemas the server reads (needs NORTHSCORE_OPENAPI_URL)
pnpm test:integration   # manual smoke test against a running API; not part of pnpm test
```

CI: `.github/workflows/api-types-drift.yml` regenerates the types weekly and fails on drift. `generated.ts` is in `.prettierignore` so formatting never causes false drift.

---

## Deployment

- **Vercel**, its own project in the Northscore team, linked to this repo. Pushes to `main` deploy to production (`mcp.northscore.ca`). Other branches get preview URLs. The build command is `pnpm build:ui`; Vercel compiles `api/*.ts` itself.
- Endpoints: `POST /mcp` (Streamable HTTP, stateless) and `GET /health`. `vercel.json` rewrites both to `api/`.
- Env vars (set in the Vercel project, never in the repo): `NORTHSCORE_STATS_API_KEY` (secret), `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` (public values), `LOGFIRE_TOKEN` (secret, optional: turns tracing on). `NORTHSCORE_API_BASE_URL` can be omitted.
- Keep any rate limit generous: Claude and ChatGPT call from shared addresses.
- MCP Registry: listed as `ca.northscore/mcp` from `server.json`. `.github/workflows/publish-registry.yml` publishes on a `v*` tag, signed with the northscore.ca DNS key. A published version cannot be changed: bump the version in `server.json`, `package.json` and `src/constants/index.ts` together (a test checks it). Docs: https://modelcontextprotocol.io/registry/quickstart
- Preview deployments are protected; how to reach one from an MCP host is in `CLAUDE.local.md`.

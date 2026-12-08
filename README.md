# Northscore MCP Server

> **This is an early demo/prototype.** The server is functional but still under active development.

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-blue)
![Status](https://img.shields.io/badge/status-prototype-orange)
<a href="https://modelcontextprotocol.io/clients" target="_blank"><img src="https://badge.mcpx.dev/?type=server" /></a>

MCP (Model Context Protocol) server for [**Northscore**](https://www.northscore.ca).

![Demo: Northscore MCP in Claude Code](assets/northscore_mcp_v0_demo.gif)

*Demo showing Claude Code using the Northscore MCP — fetching league standings, then following up in the same conversation context (recorded with an earlier tool set).*

Built with TypeScript following [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) and [OpenAI Apps SDK](https://developers.openai.com/apps-sdk) standards.

## Overview

The Northscore MCP Server enables AI agents to query Northscore's sports data securely — 4 tools covering Canadian leagues (CEBL, CFL, CPL, HoopQueens, NSL, MWBA, NPL, CHL, CJHL, U SPORTS, CCAA colleges — OCAA, ACAC, PACWEST, ACAA, MCAC — and PSL), served over **stdio** (local clients like Claude Desktop) and **Streamable HTTP** (remote hosts like ChatGPT and Claude web).

### Tools

| Tool | Purpose |
|---|---|
| `search_leagues` | Find leagues, organizations and teams by name; returns canonical entity ids, capabilities and northscore.ca links |
| `get_games` | Schedules, live scores and results with filters (sport, leagues, organizations, teams, status, dates) |
| `get_standings` | Standings for one league, one table per conference or division |
| `find_next_game` | Next scheduled game for a team |

In hosts that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) (Claude, ChatGPT), games, standings and the next game also draw as an interactive card. Other hosts ignore the card and get the same data.

Tools take canonical entity ids (for example `usports_wbb_carleton`), never free-text names: call `search_leagues` first to get them. See [AGENTS.md](./AGENTS.md) for inputs, outputs and architecture.

## Documentation

Project context, tool definitions, and architecture live in [AGENTS.md](./AGENTS.md). Future plans are in [ROADMAP.md](./ROADMAP.md). External references:

- [MCP Apps overview](https://modelcontextprotocol.io/extensions/apps/overview) and [build guide](https://modelcontextprotocol.io/extensions/apps/build)
- [OpenAI Apps SDK — MCP Apps in ChatGPT](https://developers.openai.com/apps-sdk/mcp-apps-in-chatgpt)
- [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector) for local debugging

## Prerequisites

- Node.js >= 22.17.0
- **pnpm** 10 — version pinned in `package.json` (`packageManager`); run `corepack enable` to use it automatically ([Installation Guide](https://pnpm.io/installation))

## Quick Setup

1. **Install dependencies:**

   ```bash
   pnpm install
   ```

2. **Configure environment:**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` and add your Northscore API key and the public entity directory (search and page links):

   ```env
   NORTHSCORE_STATS_API_KEY=your_api_key_here
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_PUBLISHABLE_KEY=your_publishable_key
   ```

   Without the two `SUPABASE_*` values, `search_leagues` is off and results have no page links.

3. **Run the server:**
   ```bash
   pnpm dev
   ```

## Development

```bash
pnpm dev          # Run with hot reload (stdio)
pnpm build        # Build the card, then compile TypeScript
pnpm build:ui     # Build the card only (ui/ into one HTML file)
pnpm start        # Run compiled version
pnpm type-check   # Type checking
pnpm lint         # Run ESLint
pnpm format       # Format code with Prettier
pnpm test         # Run tests (Vitest)
pnpm gen:types    # Regenerate API types from the OpenAPI spec
```

### Hosting (Vercel)

The hosted server is a framework-less Vercel project: `api/mcp.ts` serves `POST /mcp` and `api/health.ts` serves `GET /health`, both through `src/handler.ts`. It is public and needs no login. Pushes to `main` deploy to production.

Set `NORTHSCORE_STATS_API_KEY`, `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the Vercel project. To run the hosted handler locally: `pnpm dlx vercel dev`.

### Claude Desktop (stdio)

Run `pnpm build`, then point Claude Desktop at `dist/index.js`:

```json
"northscore": {
  "command": "node",
  "args": ["/absolute/path/to/northscore-mcp/dist/index.js"],
  "env": {
    "NORTHSCORE_STATS_API_KEY": "123",
    "NORTHSCORE_API_BASE_URL": "http://localhost:8080/api/v1",
    "SUPABASE_URL": "https://your-project.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": "your_publishable_key"
  }
}
```


### Debugging with MCP Inspector

```bash
npx @modelcontextprotocol/inspector node dist/index.js
```

## References

- [Model Context Protocol SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [OpenAI Apps SDK](https://developers.openai.com/apps-sdk)

## License

Copyright © 2026 Northscore Inc. All rights reserved. The source is public to read; see [LICENSE](LICENSE).

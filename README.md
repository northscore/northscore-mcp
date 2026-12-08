# Northscore MCP

The official MCP server for Canadian sports data from [Northscore](https://northscore.ca). It gives AI assistants schedules, live scores, results and standings for the current season. It is live in production, public, and needs no login.

## Connect

Hosted server: `https://mcp.northscore.ca/mcp`

- **Claude** (web and desktop): Customize, Connectors, Add, Add custom connector, then paste the URL. On Team and Enterprise plans an owner adds it first. [Claude's guide](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp)
- **ChatGPT**: add a custom MCP server with a public endpoint and enter the URL. Your plan or workspace may restrict this. [OpenAI's guide](https://developers.openai.com/apps-sdk/deploy/connect-chatgpt)
- **Other MCP clients**: use the URL as a Streamable HTTP server.

In hosts that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), games, standings and the next game also show as an interactive card. Other hosts get the same data as text.

## Tools

| Tool | Purpose |
|---|---|
| `search_leagues` | Find leagues, organizations and teams by name. Returns the ids the other tools need. |
| `get_games` | Schedules, live scores and results, filtered by sport, league, team, status and dates. |
| `get_standings` | Standings for one league, one table per conference or division. |
| `find_next_game` | The next scheduled game for a team. |

The other tools take canonical ids such as `usports_wbb_carleton`, not free-text names. Call `search_leagues` first to get them.

## Coverage

Leagues: CEBL, CFL, CPL, HoopQueens, NPL, NSL, MWBA, CHL, CJHL, U SPORTS, CCAA colleges (OCAA, ACAC, PACWEST, ACAA, MCAC) and PSL.

Not covered: player stats, leaderboards, box scores, rosters and past seasons.

## Local development

Requires Node.js 22.17 or newer and pnpm 10 (`corepack enable`).

```bash
pnpm install
cp .env.example .env   # add your Northscore API key
pnpm dev               # stdio server with hot reload
```

Other commands:

```bash
pnpm build        # build the card, then compile TypeScript
pnpm type-check
pnpm lint
pnpm format
pnpm test
pnpm gen:types    # regenerate API types from the OpenAPI spec
```

To use the local build in Claude Desktop, run `pnpm build` and add this to `claude_desktop_config.json`:

```json
"northscore": {
  "command": "node",
  "args": ["/absolute/path/to/northscore-mcp/dist/index.js"],
  "env": { "NORTHSCORE_STATS_API_KEY": "your_api_key_here" }
}
```

To debug with the [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector), run `pnpm inspect`.

## More

- [AGENTS.md](./AGENTS.md): rules and architecture for coding agents.
- [ROADMAP.md](./ROADMAP.md): ideas for later.

## License

Copyright © 2026 Northscore Inc. All rights reserved. The source is public to read; see [LICENSE](LICENSE).

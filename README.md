# Northscore MCP

![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)
![Status](https://img.shields.io/badge/status-active-brightgreen)
<a href="https://modelcontextprotocol.io/clients"><img src="https://badge.mcpx.dev/?type=server" alt="MCP server" /></a>

Northscore's MCP server for Canadian sports data from [northscore.ca](https://northscore.ca). It gives AI assistants schedules, live scores, results and standings for this season. It runs in production, is public, and needs no login.

<img src="assets/games-card.png" alt="A chat question about OHL games, answered with a Northscore card listing five final scores" width="560" />

_The games card in a chat. This picture comes from the project's test host, with sample scores._

## Connect

Server address: `https://mcp.northscore.ca/mcp`

Step-by-step setup, with examples of what you get: [northscore.ca/ai](https://northscore.ca/ai). The server is also listed in the [MCP Registry](https://registry.modelcontextprotocol.io/?q=northscore) as `ca.northscore/mcp`.

- **Claude**: Customize, Connectors, Add custom connector. Paste the address and choose "No sign-in". [Claude's guide](https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp)
- **ChatGPT**: at chatgpt.com/plugins, add a custom MCP server. Paste the address and choose "No authentication". [OpenAI's guide](https://developers.openai.com/api/docs/guides/custom-mcp-server)
- **Other MCP apps**: add it as a Streamable HTTP server.

Hosts that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview) also show games and standings as a card.

## Tools

| Tool             | Purpose                                                                                |
| ---------------- | -------------------------------------------------------------------------------------- |
| `search_leagues` | Find leagues, organizations and teams by name. Returns the ids the other tools need.   |
| `get_games`      | Schedules, live scores and results, filtered by sport, league, team, status and dates. |
| `get_standings`  | Standings for one league, one table per conference or division.                        |
| `find_next_game` | The next scheduled game for a team.                                                    |

The other tools take ids such as `usports_wbb_carleton`, not names. Call `search_leagues` first to get them.

## Coverage

Leagues: CEBL, CFL, CPL, HoopQueens, NPL, NSL, MWBA, CHL, CJHL, U SPORTS, CCAA colleges (OCAA, ACAC, PACWEST, ACAA, MCAC, RSEQ College) and PSL.

Not covered: player stats, leaderboards, box scores, rosters and past seasons.

## Local development

Requires Node.js 22.24+ or 24.24+ (24 recommended) and pnpm 10 (`corepack enable`).

```bash
pnpm install
cp .env.example .env   # add your Northscore API key
pnpm dev               # stdio server with hot reload
pnpm test
pnpm inspect           # debug with the MCP Inspector
```

All commands, the architecture and the rules for changes are in [AGENTS.md](./AGENTS.md).

## More

[ROADMAP.md](./ROADMAP.md) lists ideas for later.

## License

Copyright © 2026 Northscore Inc. All rights reserved. The source is public to read; see [LICENSE](LICENSE).

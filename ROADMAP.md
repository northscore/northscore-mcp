# Roadmap

Ideas for later. Open work is tracked as GitHub issues and listed in [AGENTS.md](AGENTS.md).

## In-app Northscore assistant

Put a chat assistant in the Northscore app that uses the same hosted MCP tools as ChatGPT and Claude.

- **Stack**: Vercel AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/mcp`). It works with many model providers.
- **Backend**: a Next.js route creates an MCP client with `createMCPClient` (Streamable HTTP, pointed at the hosted server), passes `client.tools()` to `streamText`, and closes the client in a `finally` block.
- **Frontend**: `useChat` with the same card designs as the MCP App.
- Docs: [AI SDK](https://ai-sdk.dev/docs), [MCP tools cookbook](https://ai-sdk.dev/cookbook/node/mcp-tools)

Other options considered: OpenAI AgentKit (OpenAI models only), the Claude API MCP connector (Claude only), CopilotKit (heavier dependency).

## Tools left out on purpose

Box scores, play-by-play, shots, analytics, team form, transactions and player compare. Only a few leagues support them. If added, each tool covers only the leagues that support it.

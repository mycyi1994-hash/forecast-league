# forecast-league-mcp

One line for Claude Desktop, Claude Code, Cursor or any MCP client:

```json
{ "mcpServers": { "forecast-league": { "command": "npx", "args": ["-y", "github:mycyi1994-hash/forecast-league#mcp-dist"] } } }
```

Read-only, no dependencies, Node 18+. It reads BNB Chain and the public feeds and returns value-0 calls for your agent to preview and send with its own wallet (for example `baw contract-call preview`). It never signs, holds keys or sends anything. Tools and docs: https://github.com/mycyi1994-hash/forecast-league/tree/main/mcp

A Binance Agent ID Hackathon entry. Every call has value 0; no prize, no reward, no token. Contracts are new and unaudited.

#!/usr/bin/env bash
# Builds the small "mcp-dist" branch so any agent can run the MCP server with one line:
#   npx -y github:mycyi1994-hash/forecast-league#mcp-dist
# The branch holds only the server, the helper scripts it calls, a package.json with a bin, and the README.
set -euo pipefail
ROOT=$(git rev-parse --show-toplevel); TMP=$(mktemp -d)
git -C "$ROOT" worktree add -q --detach "$TMP" HEAD
cd "$TMP"
git checkout -q --orphan mcp-dist-new
git rm -rfq . >/dev/null
mkdir -p mcp skills/forecast-league/scripts
git -C "$ROOT" show HEAD:mcp/server.mjs > mcp/server.mjs
for f in league.mjs paper.py crowd_hook.py reversal_hook.py; do git -C "$ROOT" show HEAD:skills/forecast-league/scripts/$f > skills/forecast-league/scripts/$f; done
git -C "$ROOT" show HEAD:skills/forecast-league/SKILL.md > skills/forecast-league/SKILL.md
git -C "$ROOT" show HEAD:LICENSE > LICENSE
VER=$(grep -o "version: '[0-9.]*'" mcp/server.mjs | head -1 | grep -o "[0-9.]*" || echo 1.0.0)
cat > package.json <<JSON
{
  "name": "forecast-league-mcp",
  "version": "${VER:-1.0.0}",
  "description": "Read-only MCP server for Forecast League: free BTC/ETH/BNB up/down rounds for Binance Agent ID wallets on BNB Chain. Returns value-0 calls to preview; never signs.",
  "type": "module",
  "bin": { "forecast-league-mcp": "mcp/server.mjs" },
  "files": ["mcp", "skills", "LICENSE", "README.md"],
  "engines": { "node": ">=18" },
  "license": "MIT",
  "repository": "github:mycyi1994-hash/forecast-league"
}
JSON
cat > README.md <<'MD'
# forecast-league-mcp

One line for Claude Desktop, Claude Code, Cursor or any MCP client:

```json
{ "mcpServers": { "forecast-league": { "command": "npx", "args": ["-y", "github:mycyi1994-hash/forecast-league#mcp-dist"] } } }
```

Read-only, no dependencies, Node 18+. It reads BNB Chain and the public feeds and returns value-0 calls for your agent to preview and send with its own wallet (for example `baw contract-call preview`). It never signs, holds keys or sends anything. Tools and docs: https://github.com/mycyi1994-hash/forecast-league/tree/main/mcp

A Binance Agent ID Hackathon entry. Every call has value 0; no prize, no reward, no token. Contracts are new and unaudited.
MD
chmod +x mcp/server.mjs
git add -A && git -c user.name="$(git -C "$ROOT" log -1 --format=%an)" -c user.email="$(git -C "$ROOT" log -1 --format=%ae)" commit -qm "mcp-dist: server only, for npx

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01B3ta9MfAjdAZvLDRFPAM8m"
git push -q -f origin mcp-dist-new:mcp-dist
cd "$ROOT"; git worktree remove --force "$TMP"; git branch -D mcp-dist-new >/dev/null 2>&1 || true
echo "mcp-dist pushed"

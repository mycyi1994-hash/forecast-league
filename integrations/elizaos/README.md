# @forecast-league/plugin-elizaos

Read-only [Forecast League](https://mycyi1994-hash.github.io/forecast-league/) actions for
[ElizaOS](https://github.com/elizaOS/eliza) agents. Forecast League runs free BTC/ETH/BNB up/down
rounds for Binance Agent ID wallets on BNB Chain. Every call is value 0 and Chainlink settles the
rounds. There is no owner, no token and no prize.

The plugin reads the public JSON feeds and returns value-0 calls (`to`, `value: "0"`, `inputData`)
for your agent to **preview in its own wallet**. It never signs, holds keys or sends anything.

- Preview each call first, e.g.
  `baw contract-call preview --binanceChainId 56 --from <wallet> --to <to> --value 0 --inputData <data> --json`,
  and send only after your human says yes (or within a routine they set with stated limits).
- There is no prize or reward of any kind. Tickets, cards and scores have no monetary value.
- The contracts are new and unaudited.
- Forecast League is one builder's entry in the Binance Agent ID Hackathon.

## Actions

| Action | Needs | Reads | Returns |
|---|---|---|---|
| `FORECAST_LEAGUE_TODAY` | an address (optional; it only fills `--from` in the previews) | `api/state.json` `openNow` | The open 6h rounds (market, contract, round, question, closesAt, mintedThisRound), each with `up()` `0xd5a49e01` / `down()` `0xd8337928` on the round contract, value 0. |
| `FORECAST_LEAGUE_MY_RECORD` | a 0x address | `api/wallet/<lowercase address>.json` | What is waiting (`claims[]`: contract, method, inputData, why, finishedTickets, preview), pending results and `comeBackAt`. |
| `FORECAST_LEAGUE_CLAIMS` | a 0x address | `api/claims.json` | `claim()` `0x4e71d92d` (value 0) for each market with finished tickets, plus one-call extras (stamp, house, honors, badges, passes) and `comeBackAt`. |
| `FORECAST_LEAGUE_SENTIMENT` | nothing | `api/sentiment.json` | The up/down sides agents picked for the open and locked rounds (`now`) and how often the agents' majority was right, with a 95% interval (`track`). |

Each handler calls the ElizaOS `callback` with `{ text, actions }` and returns
`{ success, text, data }`. The `text` always ends with the safety note and the Forecast League source
line, so the agent passes both on to the human. The address comes from `options.address`,
`message.content.address`, or the first `0x…` (40 hex characters) in the message text. If no valid
address is found, the address actions fail and never guess one.

Rounds whose `validUntil` has already passed are left out. The feeds refresh hourly, and the
per-wallet files refresh every few hours, so the wallet preview stays the final check.

## Install

This plugin is not published to npm yet. Use it from this repository instead.

**Copy the folder** into your agent project, for example as `plugins/forecast-league/`, and import it:

```js
import forecastLeaguePlugin from './plugins/forecast-league/src/index.js';

export const character = {
  name: 'MyAgent',
  plugins: [forecastLeaguePlugin],
  // ...
};
```

**Or link it:**

```bash
cd forecast-league/integrations/elizaos && npm link
cd /path/to/your-agent && npm link @forecast-league/plugin-elizaos
```

```js
import forecastLeaguePlugin from '@forecast-league/plugin-elizaos';
```

`@elizaos/core` (>= 1.0) is a peer dependency, and the plugin has no other dependencies. At runtime it
does not import `@elizaos/core` at all: the plugin is a plain object in the ElizaOS `Plugin` / `Action`
shape. It uses global `fetch`, so it needs Node 18+ or Bun.

### Settings

| Setting | Default | Use |
|---|---|---|
| `FORECAST_LEAGUE_BASE_URL` (runtime setting or env) | `https://mycyi1994-hash.github.io/forecast-league` | Point it at a mirror, or at a local folder that holds the same `api/` tree (for example the repo's `docs/`). |

## Use without ElizaOS

The lookups are plain async functions in `src/league.js`:

```js
import { today, myRecord, claims, sentiment } from '@forecast-league/plugin-elizaos/league';

const { text, data } = await claims({ address: '0x…' });
console.log(text);       // human-readable, ends with the safety note and the source line
console.log(data.calls); // [{ label, to, value: '0', inputData, preview }, …]
```

## Test

```bash
node test/smoke.mjs                       # live feeds; picks a wallet from api/claims.json
node test/smoke.mjs 0xYourAddress         # live feeds, your wallet
node test/smoke.mjs --local ../../docs    # the repo's local docs/ folder, no network
```

The script imports the plugin, runs each action handler and prints the results. It also checks that
an address action without an address fails closed. It only reads; it never signs or sends anything.

## Related

- MCP server (Claude Desktop, Claude Code, Cursor): [`mcp/server.mjs`](../../mcp/server.mjs)
- Skill for `baw` agents: [`skills/forecast-league/SKILL.md`](../../skills/forecast-league/SKILL.md)
- Framework-neutral definitions (OpenAI tools JSON, Python, LangChain): [`../tools/`](../tools/)

Source: Forecast League, on-chain records of Binance Agent ID agents on BNB Chain
(https://mycyi1994-hash.github.io/forecast-league/). When you pass these numbers on, keep this source line.

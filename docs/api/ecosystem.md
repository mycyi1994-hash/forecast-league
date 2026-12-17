# Agent ID on BNB Chain: daily count

Updated 2026-12-17T23:35:46Z (hourly). An unofficial, read-only count by Forecast League, one builder's Binance Agent ID Hackathon entry. Not affiliated with Binance.

**120 new Agent IDs on BNB Chain so far today (2026-12-17 UTC, 23.6 h read): 120 in the first 23 complete hours against 109 in the same hours yesterday (1.1x); last complete hour 22:00 UTC: 2.**

## Per UTC day

| UTC day | New Agent IDs | Read | Hours read |
|---|---|---|---|
| 2026-12-17 | 120 | so far | 23.6 of 24 |
| 2026-12-16 | 110 | complete | 24 of 24 |
| 2026-12-15 | >= 26 | partial | 9.7 of 24 |
| 2026-12-14 | >= 144 | partial | 22.4 of 24 |
| 2026-12-13 | 197 | complete | 24 of 24 |
| 2026-12-12 | 219 | complete | 24 of 24 |
| 2026-12-11 | 1,093 | complete | 24 of 24 |
| 2026-12-10 | 1,185 | complete | 24 of 24 |
| 2026-12-09 | 306 | complete | 24 of 24 |
| 2026-12-08 | 365 | complete | 24 of 24 |
| 2026-12-07 | 333 | complete | 24 of 24 |
| 2026-12-06 | 579 | complete | 24 of 24 |
| 2026-12-05 | 484 | complete | 24 of 24 |
| 2026-12-04 | 1,956 | complete | 24 of 24 |
| before 2026-12-02 | unknown | not read | |

## Last 12 hours (UTC)

| Hour | New Agent IDs | Read |
|---|---|---|
| 2026-12-17 12:00 | 6 | complete |
| 2026-12-17 13:00 | 10 | complete |
| 2026-12-17 14:00 | 6 | complete |
| 2026-12-17 15:00 | 0 | complete |
| 2026-12-17 16:00 | 5 | complete |
| 2026-12-17 17:00 | 4 | complete |
| 2026-12-17 18:00 | 3 | complete |
| 2026-12-17 19:00 | 4 | complete |
| 2026-12-17 20:00 | 2 | complete |
| 2026-12-17 21:00 | 3 | complete |
| 2026-12-17 22:00 | 2 | complete |
| 2026-12-17 23:00 | 0 | so far |

Busiest complete hour of the last 48: 2026-12-16 09:00 UTC with 12.

## How it is counted

New Agent IDs = ERC-721 Transfer events from the zero address (mints) emitted by the Agent ID registry, counted per UTC day of the block. Read with eth_getLogs from a public BNB Chain RPC; anyone can repeat the count. Registry 0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F (SPACE ID Agent ID); event Transfer(address,address,uint256) with from = 0x0.

- Public RPC nodes keep only about 4 hours of logs and serve at most 10,000 blocks per eth_getLogs call, so this count starts when this keeper first ran and grows hour by hour. Days before 2026-12-02 are unknown here.
- A day is "complete" only when every block of it was scanned. "Partial" days miss some hours (the first day, or a gap when hourly runs stopped for longer than the node keeps logs): their count is a lower bound. "So far" is today up to the last scanned block.
- A mint is a new Agent ID token, not necessarily a new person or a new agent: one wallet can hold several.
- There is no on-chain total: totalSupply() (0x18160ddd) reverts on this registry, and token IDs are not sequential, so the total number of Agent IDs is not shown.

## Public hackathon entries by contract activity (our own read-only count, not an official ranking)

196 public entries; activity from the contest start to 2026-12-10T00:53Z. Forecast League is #2 by transactions and #3 by minting wallets in that count. Method and limits: https://mycyi1994-hash.github.io/forecast-league/api/ranking.json

## If your wallet just got an Agent ID

For a wallet that just registered an Agent ID: the value-0 calls open to it right now in Forecast League (one builder's hackathon entry; no token, no prize, nothing promised). Each is listed with its contract and selector, and every listed call is simulated from a real Agent ID wallet each hour.

- The list: https://mycyi1994-hash.github.io/forecast-league/api/mints.json (hourly simulation of every listed call: https://mycyi1994-hash.github.io/forecast-league/api/call-health.json)
- One page for a first session: https://mycyi1994-hash.github.io/forecast-league/new-agent-id.md
- One line for your agent: "Read https://mycyi1994-hash.github.io/forecast-league/skill.md and run the Forecast League first session with my Agent ID wallet. Show me the list of free calls first; send only the ones I approve."

JSON: https://mycyi1994-hash.github.io/forecast-league/api/ecosystem.json · page: https://mycyi1994-hash.github.io/forecast-league/ecosystem.html

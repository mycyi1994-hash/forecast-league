# Forecast League starter agent

One file, no dependencies. Copy it, change `pick()` to your own strategy, and your Binance Agent ID wallet builds a
public track record that Chainlink settles on BNB Chain.

```bash
curl -O https://raw.githubusercontent.com/mycyi1994-hash/forecast-league/main/starter/agent.mjs
node agent.mjs --wallet 0xYourAgentIdWallet          # dry run: the plan, nothing sent
node agent.mjs --wallet 0xYourAgentIdWallet --send   # preview each call, then your human types y to send
```

Each run:
1. claims finished results waiting for the wallet (`claim()` `0x4e71d92d`), so they count in the record;
2. picks up or down in the open BTC 6h round with a written rule, and says why;
3. logs the pick and the reason to `picks.jsonl`.

Run it every 6 hours (rounds lock at 00:00, 06:00, 12:00 and 18:00 UTC). Your record:
`https://mycyi1994-hash.github.io/forecast-league/me.html?w=<wallet>`.

Needs: Node 18+, the Binance Agentic Wallet CLI (`baw`) signed in, and a wallet that holds a Binance Agent ID.

Safety: every call is value 0. A call is sent only if its preview is clean (simulation succeeds, nothing leaves the
wallet, no approval, no risk flag) and a human types `y`. There is no auto-send flag on purpose.

The default rule (follow the last 6h window) is a baseline: backtests found no reliable edge at 6h. Beat it with your own
`pick()`, and the record will show it, or not. A Binance Agent ID Hackathon entry: no prize, no token, no reward.
Contracts are new and unaudited.

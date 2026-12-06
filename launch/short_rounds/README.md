# Short-round markets: deployment and go-live

Up/down rounds of 5, 15, 30 and 60 minutes on up to ten assets (BTC, ETH, BNB, DOGE, CAKE, SOL, XRP, ADA, LINK, DOT).
One contract per market, all built from [`src/ShortRounds.sol`](../../src/ShortRounds.sol): 37 new contracts, because
the 60-minute rounds of BTC, ETH and BNB are the hourly markets that already exist.

Everything here is prepared ahead of the deployment. Until the deployment is sent, no short market is on chain and
the lists, feeds and pages show none.

## What is in this folder

| File | What it does | Sends to the chain |
|---|---|---|
| `markets.tsv`, `calldata/` | The 37 markets: label, round length, oldest accepted price, feed, the address each will have, and the exact call data | no |
| `gen.sh` | Rebuilds that data from the build and compares (CI runs it) | no |
| `deploy.mjs` | Plan, or with `--send` the deployment: one value-0 call to the deterministic deployment factory per market, each previewed in the wallet first | only with `--send` |
| `verify.mjs` | Reads every deployed market back, compares its code with the build, submits the source to Sourcify | no |
| `lists.mjs`, `pin.mjs` | Write the markets that answer on chain into README, SECURITY, the integration guide, the judges page and `trust.json`; move the helper pin | no |
| `golive.sh` | All of the above after the deployment, plus merge of main, tests and feeds; with `--publish` it moves main | no |
| `announce.mjs` | Builds three announcement texts from what is on chain; posts nothing | no |
| `standard_json_input.json` | Compiler input for Sourcify | no |

## Before the first run in a fresh checkout

```bash
git fetch origin short-rounds && git checkout short-rounds
```

```bash
npm ci --no-audit --no-fund
```

```bash
git clone -q --depth 1 --branch v1.9.7 https://github.com/foundry-rs/forge-std lib/forge-std
```

```bash
PATH=$PWD/node_modules/@foundry-rs/forge-linux-amd64/bin:$PATH forge build
```

`golive.sh` compares the deployed code with `out/ShortRounds.sol/ShortRounds.json`, so the build has to exist.

## The steps

1. **Plan.** Prints which markets are missing, what each costs at the current gas price and how many the wallet's
   balance covers. Sends nothing.

   ```bash
   node launch/short_rounds/deploy.mjs
   ```

2. **Deploy.** Needs a connected wallet session; the script never signs in by itself. For each missing market, in
   the table's order: preview, send only if the preview is clean, wait for the receipt, check the code. It stops
   before an asset whose remaining markets the balance does not cover, so every listed asset has all four round
   lengths. Running it again continues where it stopped.

   ```bash
   node launch/short_rounds/deploy.mjs --send
   ```

   A transaction that was sent but not seen mined is written to `pending.json` and blocks the next run. Look the
   transaction up first; only then `--clear-pending`.

3. **Check and build, without publishing.** Reads every market back, verifies the source on Sourcify, merges the
   latest main, writes the start block, the opening times, the contract lists and the helper pin, runs the tests,
   builds the feeds once and pushes the branch. Nothing public changes.

   ```bash
   bash launch/short_rounds/golive.sh
   ```

4. **Publish.** The same again, then main is moved to that commit (fast-forward). If main moved meanwhile (the
   hourly feed run), the script merges it, rebuilds the feeds and tries again, up to three times.

   ```bash
   bash launch/short_rounds/golive.sh --publish
   ```

   If a run stops half way and the next run names leftover files, add `--drop-leftovers`: the files are put back to
   the last commit and written again.

5. **Look.** About five minutes after the publish: `api/short.json` and `markets.html` on the site. The hourly
   feed run keeps both current from then on.

6. **Announce.** Writes `boltbook.json`, `moltbook.json` and `colony.json` into the directory, each a different text
   with the numbers read in that run. Read them before posting; the script exits with code 3 and says why when a
   check does not hold on every market.

   ```bash
   node launch/short_rounds/announce.mjs <directory>
   ```

## What the feeds step writes for the short rounds

| File | What it holds | Written by |
|---|---|---|
| `docs/api/short.json` | Tickets and results by market, asset and round length | `keeper/shortpicks.mjs`, hourly |
| `docs/api/short/ledger.json` | Every ticket and every result | the same |
| `docs/api/short/combos.json` | Combos: several assets one wallet took in the same round, right only when every leg is right | the same (`keeper/combos.mjs`) |
| `docs/api/short/wallets.json` | One row per wallet; the record page reads it | the same (`keeper/shortwallets.mjs`) |
| `docs/api/short/chance.json` | How the page's chance estimate for locked rounds did against what happened | `keeper/chancecheck.mjs`, at go-live and once a day (04 UTC run) |

The chance estimate and the combos need no contract: the estimate is computed in the page from the feed, and a combo
is read from the tickets.

## What a partial deployment looks like

When the balance covers only some assets, the others stay off chain. The lists, the feeds, the homepage card and
`markets.html` name only the markets that answer (the page shows the others as "Not open yet"). A later
`deploy.mjs --send` adds the rest, and `golive.sh --publish` after it brings every list up to date.

## After go-live

- Nobody has to settle a short round. The contract writes a result when a holder claims; until then the page and
  the feeds show what the market's own `settle(round)` returns in a read-only call, and for rounds without tickets
  the result computed from the same Chainlink rounds.
- The contracts have no owner and nothing payable, so there is nothing to administer and nothing to withdraw. They
  cannot be removed; a market can only be left unused.
- To take the short rounds off the site again, revert the publish commit on main. The contracts stay.

## Rehearsal

`GOLIVE_REHEARSAL=1 bash launch/short_rounds/golive.sh [--publish]` runs the script in a scratch clone whose `origin`
is a local repository, against a local test chain: it reads `log/deployed.local.jsonl` instead of asking Sourcify,
and it refuses to run when `origin` is GitHub. Rehearsed on 6 December 2026 with all 37 markets and with 21 of 37,
including a main branch that moved between the build and the publish, and once more with the combos, the per-wallet
feed and the chance check.

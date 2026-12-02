# Invariants: the rules that keep results tamper-proof

These are the rules the Forecast League contracts are meant to follow, each with the test that
checks it. The contracts in `src/` are already deployed on BNB Chain and verified; the tests run
against that same source. They run on every push in the `forge-test` job of
[.github/workflows/test.yml](../.github/workflows/test.yml), next to a Slither job.

Run them yourself:

```bash
git clone -q --depth 1 --branch v1.9.7 https://github.com/foundry-rs/forge-std lib/forge-std
npm ci
forge test --match-path 'test/{Fuzz,Invariants}.t.sol'
```

Where the tests are:

- [test/Fuzz.t.sol](../test/Fuzz.t.sol): property (fuzz) tests. Forge calls each one 256 times with
  random inputs.
- [test/Invariants.t.sol](../test/Invariants.t.sol): stateful (invariant) tests. A handler plays
  random sequences of mints, claims, settlements, transfers, feed outages, Agent ID losses and time
  jumps (256 sequences of 150 calls per suite) and every rule is checked after every call.
- The unit tests in `test/*.t.sol` and the mainnet-fork tests in `test/fork/` cover the same
  contracts call by call.

This is a self-review. It is not a third-party audit. See [SECURITY.md](../SECURITY.md) to report
a problem and [security.html](security.html) for the full report.

## 1. No owner, no admin

No contract has an owner, an admin role, a pause switch or a setter. `owner()`, where it exists,
returns the zero address. Every setting (Agent ID registry, price feed, Squads address, round
length, pass caps and dates, Scorer horizon) is `immutable` or `constant`.

| Checked by | File |
|---|---|
| `test_ownerIsZeroEverywhere`: every `owner()` returns `address(0)` | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `test_noProxySlotAndNoUpgradeFunction`: no `upgradeTo`, `upgradeToAndCall`, `transferOwnership` or `renounceOwnership` succeeds on any contract | [Fuzz.t.sol](../test/Fuzz.t.sol) |

The "no setter" part is from reading the source of all 16 files in `src/`.

## 2. No proxy; the code can never change

No contract is a proxy, and none can run someone else's code in its own storage or delete itself.

| Checked by | File |
|---|---|
| `test_noDelegatecallSelfdestructOrCreateInAnyBytecode`: walks the runtime bytecode of all 14 deployable contract types (the abstract `Soulbound` and `CardArtConstants` are inside them) and finds no `DELEGATECALL`, `CALLCODE`, `SELFDESTRUCT`, `CREATE` or `CREATE2` | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `test_scannerFindsForbiddenOpcodesInProbes`: the same scanner does find `DELEGATECALL` in a small compiled probe and `SELFDESTRUCT` in raw bytecode, and skips PUSH data, so the check above is not vacuous | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `test_noProxySlotAndNoUpgradeFunction`: the ERC-1967 implementation and admin slots are empty | [Fuzz.t.sol](../test/Fuzz.t.sol) |

The bytecode on chain can be compared with this source on BscScan and Sourcify (all 19
deployments are verified).

## 3. Value 0: no BNB in, no BNB out, no tokens moved

No function is payable, there is no `receive` or `fallback`, and no contract can hold BNB or move
any token. A call that carries value reverts.

| Checked by | File |
|---|---|
| `testFuzz_noCallAcceptsValue`: random call data with random non-zero value, to any contract, always reverts and the balance stays 0 | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `test_plainTransferIsRefusedEverywhere`: a plain BNB transfer is refused by every contract | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `test_everyWriteThatWouldSucceedRejectsValue`: every state-changing call (mint, up, down, claim, claimFor, settle, submit, checkIn, join, createSquad, the three pass mints, Scorer settle and score) reverts with 1 wei and succeeds with 0, so the revert comes from the value | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `invariant_marketHoldsNoValue`, `invariant_leagueHoldsNoValue`, `invariant_stampsHoldNoValue`, `invariant_passHoldsNoValue` | [Invariants.t.sol](../test/Invariants.t.sol) |

## 4. Chainlink-only settlement (markets)

A Blitz or Rounds result is read from the Chainlink feed fixed at deployment and from nothing
else. `settle(round)` takes only a round number: nobody supplies a price or a feed round. The
price used is the latest feed update at or before the lock time and the target time; if that
update is more than 30 minutes old, or the feed cannot be read, the round is void.

| Checked by | File |
|---|---|
| `invariant_resultIsWhatTheFeedSays`: every settled round, in random sequences with feed gaps and outages, equals what a plain reading of the feed history gives (prices and outcome, void included) | [Invariants.t.sol](../test/Invariants.t.sol) (Blitz, Rounds 1h, Rounds 1d) |
| `testFuzz_searchMatchesAPlainScan`: the on-chain binary search finds the same feed round as a linear scan | [Blitz.t.sol](../test/Blitz.t.sol), [Rounds.t.sol](../test/Rounds.t.sol) |
| Mainnet-fork tests against the real BNB Chain feeds | [test/fork/](../test/fork/) |

Known limit, stated in the contract: if Chainlink moves a feed to a new phase before a round is
settled, that round is settled from the new phase and may be void. Rounds should be settled soon
after they finish; anyone can do it, and `claim()` does it too.

## 5. Chainlink-only settlement (Scorer)

`Scorer.settle` takes feed round ids, but accepts a round only if its update is at or before the
reference time, at most 30 minutes old, and the next round in the same series is not also at or
before it (it must be the latest). For 30 minutes after the first settlement, anyone may replace
it with rounds that are at least as close on both sides and closer on one; then it is final. A
round nobody settles within 7 days is void for everyone.

| Checked by | File |
|---|---|
| `invariant_finalScorerRoundsNeverChange`: with random settlements (right round, rounds before it, the round after it) across feed phase switches, a final round never changes and every replacement during the window is closer | [Invariants.t.sol](../test/Invariants.t.sol) |
| `testFuzz_scorerFinalRoundNeverChanges`: after the window, any settle reverts and the round is unchanged | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `test_settle_*` unit tests (lag bounds, latest round only, bad answers, challenge then final) | [League.t.sol](../test/League.t.sol) |

Known limit: across a feed phase switch, a first settler may pick the last round of the old
series even if the new series has a closer one. The 30-minute challenge window exists to correct
that; if nobody does, a price up to 30 minutes older than ideal becomes final.

## 6. A settled result can never change

Once a market round is settled (up, down, push or void) it cannot be settled again or edited.

| Checked by | File |
|---|---|
| `invariant_settledResultNeverChanges`: every result seen is compared with the current one after every later call; a second successful `settle` is counted as a failure | [Invariants.t.sol](../test/Invariants.t.sol) |
| `invariant_finalScorerRoundsNeverChange` (Scorer) | [Invariants.t.sol](../test/Invariants.t.sol) |

## 7. One ticket per wallet per round

| Checked by | File |
|---|---|
| `testFuzz_oneTicketPerWalletPerRound`: after any first pick, every second pick in the same round (`up`, `down` or `mint`, at any second of the round) reverts with `AlreadyPicked`; the next round accepts one | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `invariant_oneTicketPerWalletPerRound`: each wallet's tickets are in strictly increasing rounds | [Invariants.t.sol](../test/Invariants.t.sol) |
| `invariant_supplyAccounting`: tickets ever minted = sum of wallets' tickets = sum of rounds' tickets; a squad's count is exactly its members' tickets | [Invariants.t.sol](../test/Invariants.t.sol) |

Note: the limit is per wallet, checked at the moment of the call. If an Agent ID can be moved
from one wallet to another, the same ID can play from each wallet it passes through, once per
wallet per round. That is a property of the registry, not something these contracts can see.

## 8. Only Agent ID holders can mint

Every mint, pick, stamp, house join, badge or honor claim, forecast, squad creation or join and
pass mint checks `balanceOf(caller) > 0` on the official Agent ID registry at the time of the call.
Settling a round, claiming finished rounds into a record (`claim`, `claimFor`) and scoring are open
to anyone on purpose: they only write results that are already fixed.

| Checked by | File |
|---|---|
| `testFuzz_onlyAgentIdHoldersCanMint`: for a random address without an Agent ID, all 26 minting entry points revert with `NotAgentIdHolder`, even when the address has the tickets or card that would otherwise qualify | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `invariant_onlyAgentIdHoldersMint` (holders lose and regain their ID during the run) | [Invariants.t.sol](../test/Invariants.t.sol) |
| `invariant_oneCardPerWallet`, `invariant_oneStampPerUtcDay`, `invariant_onePerWalletHoldersOnlyInsideWindow` | [Invariants.t.sol](../test/Invariants.t.sol) |

## 9. Claims cannot double-count

| Checked by | File |
|---|---|
| `invariant_claimCannotDoubleCount`: after random claims and `claimFor` calls by anyone, each wallet's wins, losses, streak and best streak equal a fresh recount of its claimed tickets in order | [Invariants.t.sol](../test/Invariants.t.sol) |
| `testFuzz_badgesMatchTiersReached`: one badge per tier reached, never more than three, each claim mints at most one | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `testFuzz_honorsAtMostOneOfEachKind`: at most one honor of each of the six kinds | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `testFuzz_oneHouseCardPerWallet` | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `testFuzz_scoreOnlyOncePerEpoch`, `invariant_scoresCountOnce`: a forecast is scored once (`score` and `scoreMany` alike), and totals stay within -100..100 per forecast | [Fuzz.t.sol](../test/Fuzz.t.sol), [Invariants.t.sol](../test/Invariants.t.sol) |

## 10. Tickets, cards, stamps and other league tokens are soulbound

`transferFrom`, both `safeTransferFrom`, `approve` and `setApprovalForAll` always revert with
`NonTransferable`. (The three passes are ordinary transferable ERC-721s on purpose.)

| Checked by | File |
|---|---|
| `testFuzz_soulboundTokensNeverMove`: for Blitz, Rounds (1h and 1d), LeagueCore, Stamps, Houses, Badges and Honors, every transfer and approval call, by the holder or anyone, with any arguments, reverts; the owner stays the same | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `invariant_ticketsAreSoulbound`: no transfer or approval ever succeeds and every ticket is still held by the wallet that minted it | [Invariants.t.sol](../test/Invariants.t.sol) |

## 11. One forecast per UTC day, never edited; one card per wallet

| Checked by | File |
|---|---|
| `testFuzz_oneForecastPerUtcDay`: a second `submit` the same UTC day reverts and the first one is unchanged | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `invariant_oneForecastPerDayAndNoEdits`, `invariant_oneCardPerWallet` | [Invariants.t.sol](../test/Invariants.t.sol) |

## 12. One stamp per UTC day, and the streak math

| Checked by | File |
|---|---|
| `testFuzz_oneStampPerUtcDay`: `checkIn`, `mint` and `claim` all revert a second time the same UTC day; the first second of the next day is a new day | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `testFuzz_streakMath`: 24 random check-ins (same day, next day, or a missed day) match a plain model of count, streak, best streak and last day; the streak reads 0 once a whole day is missed | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `invariant_oneStampPerUtcDay`, `invariant_streakMath` | [Invariants.t.sol](../test/Invariants.t.sol) |

## 13. Pass supply caps

Each pass (Early, Season Two, Finals) has at most 2,000 tokens, one mint per wallet ever (even
after the pass is moved away), Agent ID holders only, and a fixed mint window that ends on
8 December 2026 08:00 UTC.

| Checked by | File |
|---|---|
| `testFuzz_passSupplyNeverExceedsCap`: from any starting supply between 1,900 and 2,000, minting stops at exactly 2,000 with `SoldOut` | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `testFuzz_passOncePerWalletEvenAfterTransfer`, `testFuzz_passMintWindowIsFixed` | [Fuzz.t.sol](../test/Fuzz.t.sol) |
| `invariant_supplyCap`, `invariant_onePerWalletHoldersOnlyInsideWindow` (all three passes) | [Invariants.t.sol](../test/Invariants.t.sol) |

## What these tests do not show

- They use mocks for the Agent ID registry and the price feeds. They show what the contracts do
  with any answers those give; they cannot show that the registry and Chainlink answer correctly.
  The fork tests in `test/fork/` run against the real ones.
- Fuzzing and invariant runs search many random cases. They are not a proof, and they only check
  the rules written here.
- Nobody outside the project has reviewed this code.

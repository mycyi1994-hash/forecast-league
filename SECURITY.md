# Security policy

## Reporting a vulnerability

Please report a vulnerability privately, through a GitHub private security advisory on this
repository:

**https://github.com/mycyi1994-hash/forecast-league/security/advisories/new**

Please do not open a public issue, pull request or discussion for it, and do not post it
elsewhere until it has been looked at.

A useful report says which contract and function, what an attacker can do, and how: a transaction
sequence, or better a Foundry test that fails (the mocks in `test/` and the mainnet-fork setup in
`test/fork/` are a good start). You will get an answer in the advisory thread. This is a
one-person project, so it may take a few days.

## What can and cannot be fixed

The contracts are deployed and have no owner, no proxy and no upgrade path. Nobody, including the
builder, can pause, patch or change them. If a real problem is found, what can be done is:

- say so publicly, in the advisory and on the site, with the affected contracts and rounds;
- stop pointing the website, the agent skill and the keeper scripts at the affected contract;
- deploy a corrected contract at a new address, where that makes sense (for example a new Scorer
  that scores the same LeagueCore submissions again).

No funds are at risk in the usual sense: every call has value 0, no contract can hold or move BNB
or tokens, and the league's tokens have no monetary value. A vulnerability here means something
like a result that can be changed, a record that can be inflated, or a rule that can be broken.

## Scope

The 19 deployed contracts listed in [README.md](README.md#deployed-contracts-bnb-chain-mainnet),
all on BNB Chain mainnet (chain id 56), built from the source in `src/`:

| Contract | Address | Source |
|---|---|---|
| Blitz BTC/USD, 6h | `0x2fadB6739A076b236fbd44e19f64ab158ccFBa2C` | `src/Blitz.sol` |
| Blitz ETH/USD, 6h | `0x621B9fEd6FF2f0FC73e26264A401F7d12644A0A1` | `src/Blitz.sol` |
| Blitz BNB/USD, 6h | `0xA782Ac207fE33f6120d9c2EF9553A55C47CFbbE9` | `src/Blitz.sol` |
| Rounds BTC/USD, 1h | `0x09A645aa6cc6b0eB320dCF3982bcaA6A22b32629` | `src/Rounds.sol` |
| Rounds ETH/USD, 1h | `0x8b998abA2BeeebF7ceBf565bC53BC575693c07a4` | `src/Rounds.sol` |
| Rounds BNB/USD, 1h | `0x66613fD9a2c70d4cB56D920bDd0D56bA95BD2736` | `src/Rounds.sol` |
| Rounds BTC/USD, 1d | `0x9e521add6F67EEe0Fe5c0b8ef32cb4543f7af50E` | `src/Rounds.sol` |
| LeagueCore (card) | `0x79F55DAa8a3CF2Eb76EE40e26ff6E244a4cC1eD4` | `src/LeagueCore.sol` |
| Scorer | `0x5ea789e7cd9C157793dDA75959829F8C1527C16b` | `src/Scorer.sol` |
| Squads | `0x1eAeEE5BA7582858b266920E79938203E92120D0` | `src/Squads.sol` |
| Stamps | `0x30b6b8C67Ab2239185536ba3766e8cb05BFd18ae` | `src/Stamps.sol`, `src/Soulbound.sol` |
| Houses | `0x8433AD00601C57cE9F144b20A32aE478EEe831AE` | `src/Houses.sol`, `src/Soulbound.sol` |
| Badges | `0xF706Aeb7E1B6A44139205dF3043bf68cCf386918` | `src/Badges.sol` |
| Honors | `0x3e73bC0309c72EA69bD74CaDEC943668291Ca6ed` | `src/Honors.sol`, `src/Soulbound.sol` |
| CardArt | `0x28BC6537d0D47aC4F50944Fc9949012f5cb54E45` | `src/CardArt.sol`, `src/CardArtConstants.sol` |
| CardArtData | `0xc2a08897b48664d31be71C79f8D54882f1A5ffe3` | `src/CardArtData.sol` |
| Early Pass | `0xf467a5941F8DedE54583754aC7448FB62ae0b9D4` | `src/EarlyPass.sol` |
| Season Two Pass | `0x74f35B8315D76dEaEcb7034918325815458261A4` | `src/SeasonTwoPass.sol` |
| Finals Pass | `0x9Df6ba1868d2C149FdA5FE67491f67C07C31e6B5` | `src/FinalsPass.sol` |

<!-- short-rounds:begin (written by launch/short_rounds/lists.mjs from what answers on chain) -->
Also in scope: the 37 short-round markets built from `src/ShortRounds.sol` (rounds of 5, 15, 30 and 60 minutes), listed under "Short-round markets" in [README.md](README.md#short-round-markets-37). Same rules as the other markets; in addition: a round is void when the feed had no update within the market's `MAX_LAG` before the lock time or the result time.
<!-- short-rounds:end -->

In scope, for example: changing or forging a settled result; settling from anything other than
the configured Chainlink feed; minting without an Agent ID; more than one ticket per wallet per
round, one forecast or stamp per wallet per UTC day, or one card, house card or pass per wallet;
inflating a record, badge, honor or score; moving a soulbound token; a pass beyond 2,000; any way
to make a contract accept or hold value; anything that breaks a rule in
[docs/invariants.md](docs/invariants.md).

## Out of scope

- The Binance Agent ID registry and the Chainlink price feeds themselves. The contracts trust
  their answers. Reports about how the contracts handle bad or missing answers are in scope.
- Behaviour already documented in the source or in `docs/invariants.md`: a round settled after a
  feed phase change may be void; a Scorer round across a feed phase change may keep an older
  price if nobody challenges it within 30 minutes; a call sent in the last seconds of a round or
  day may land in the next one; the Agent ID gate is checked per wallet at the time of the call.
- The website (`docs/`), the read-only keeper and agent scripts, the MCP server and the agent
  skill. Problems there are welcome as normal issues, unless they could make a user sign
  something they did not intend: then please use a private advisory too.
- The OpenZeppelin library code used by the passes, unless the problem is in how it is used here.
- Gas cost, denial of service of view functions that are only reads, best-practice and style
  remarks, and findings from automated tools without a working attack. The Slither results are
  already published and triaged in [docs/security.html](docs/security.html).
- Spam, social engineering, and anything that needs a compromised wallet or private key.
- Earlier, abandoned deployments (the first LeagueCore and Scorer named in README.md).

## Rewards

There is no bug bounty and no money for reports: the project offers no rewards of any kind. With
your permission, a valid report is credited publicly by name or handle in the advisory, in this
repository and on [docs/security.html](docs/security.html).

## What has been done so far

A self-review, not a third-party audit: Slither static analysis with every finding triaged,
property-based fuzz tests and stateful invariant tests, on top of the unit and mainnet-fork tests.
The report is [docs/security.html](docs/security.html); the rules and their tests are in
[docs/invariants.md](docs/invariants.md).

# Agent ID mint safety checker — 2026-12-12T07:44 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 138876395. 5319 contracts checked: 871 ask for value, 675 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- AgentGate Pioneer `0xb90669f8eca744aa13a8de5623c3d24dd5026cb9`: has an owner with admin powers
- Bridgely `0x603fc142bfef4e8e86972b04e9629bc971d7970a`: has an owner with admin powers
- Aurum Pass `0x9d78b216ae96060895837c60df84893cd5ac34f2`: has an owner with admin powers
- Syntaxia `0xa9b060551764f3213a64a449fd3d06db3b8cbcff`: has an owner with admin powers
- Cogentbyte `0xde94d86fdd2eeb66aaef837e43134a5d505dc39d`: has an owner with admin powers
- Pandalie `0xd16b4f614c9d4259ec3eeecee0cd41d98bef271e`: has an owner with admin powers
- Chamelion `0xd0dbacdb6965f963997a31672b8ceb8c3ef1c83c`: has an owner with admin powers
- Saturnyx `0xde3e3e9e2f87f285f0f26ea54923a933b10df140`: has an owner with admin powers
- Yieldora `0xe7105afbe91dbd247a79d3305c91bed151635dfd`: has an owner with admin powers
- Epsilune `0x6fc11cf9b5995a41196dc257060930e6880ddbca`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

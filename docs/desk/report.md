# Agent ID mint safety checker — 2026-12-05T15:12 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 137592821. 5319 contracts checked: 875 ask for value, 673 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Pandaroo `0xb5ece9965b415e9ff5314c70fee07d83557b883f`: has an owner with admin powers
- Volcanya `0x729163bd240f1b0cd0e4e48a0931771b76143654`: has an owner with admin powers
- Logger NFTs `0x4fc2245eb165f7e41749f2f8cb50379dc5f01526`: has an owner with admin powers
- Canyonix `0x7e723eb7b608b15e26f778e20202dd9bb574f6fe`: has an owner with admin powers
- QuantumAgents `0x47a2911f3973309fdb1c857cbcfa3d0a4c5fd613`: has an owner with admin powers
- MistBoxAgent `0xf2e48ca6d5e2d1ab59b2113ecce0bf8425187263`: has an owner with admin powers
- Walletto `0x6ead179909942f9dc748a74349fbf827fb9d37cd`: has an owner with admin powers
- Worldygg Tree `0x2ed9e0a6992ba22b48c2fc2def6bb2365301a0d0`: has an owner with admin powers
- Cabinette `0xa8543350e5accacc780c9613bfa2fb9b52d3858e`: has an owner with admin powers
- Shard Id `0x5c46de8d0c5dfdf535558d363f492967cd5e146b`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

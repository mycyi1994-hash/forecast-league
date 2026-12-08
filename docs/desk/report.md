# Agent ID mint safety checker — 2026-12-08T09:12 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 138120652. 5319 contracts checked: 872 ask for value, 678 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- AgentGate Pass `0x5b63bd45e61a2e6540548c3509b598b6384206c5`: has an owner with admin powers
- Neonnodefox `0x579f24c07936616607987f0eb449779907eb9e2b`: has an owner with admin powers
- Agent Squad Pass `0x941be8f79e1a8e5bcadd883a1e96c3809d6ba6b2`: has an owner with admin powers
- Baiwor Passport `0x0c458d61848ef7ffd753fbdd1179a7053a60661f`: has an owner with admin powers
- SunHarvest `0x2d9943d20930ec59d7b432a0cf30521f8c0cc016`: has an owner with admin powers
- Pilotdragon `0x2e93d00967fb9ac4961f3b23206f259100cca638`: has an owner with admin powers
- Auditrix `0x13eea6a99720e2c9ddeda9b28d7ef5306b7322f4`: has an owner with admin powers
- Fren Coin `0xb47927a5d065f034121722d82226fc56dd2cd908`: has an owner with admin powers
- Nois Gate Badge `0xdbbc0362993beeda917ba961d4bdf092189b6620`: has an owner with admin powers
- Rocketrix `0xbb05dd3fdf0f25c369ef90a715ac68d5622a7710`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

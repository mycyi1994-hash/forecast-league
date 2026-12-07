# Agent ID mint safety checker — 2026-12-07T03:22 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 137882120. 5319 contracts checked: 860 ask for value, 679 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Undead NFTs `0xc92bec9160506065e515b225721a749fad7664e9`: has an owner with admin powers
- AgentSummit `0x37896f6e9b8a18e4fb2be1989fa8bb5a4247179d`: has an owner with admin powers
- Cupcakia `0xe2ca00c356dbed58b289e0fad56b285c4214ca22`: has an owner with admin powers
- Agent Daily Badge `0xde77169dbfd29de85a3398d0732aa678fbfee29c`: has an owner with admin powers
- BN Agent File `0x6b1719eefcb271778c40f0cfd71c8651adbde5d1`: has an owner with admin powers
- Shadow Agent `0x61cf75ee3bd6ec844328627251a3e73b62dc9914`: has an owner with admin powers
- Cipheragent `0xb967642f8a74565a19d399b8be3fe73b618017ce`: has an owner with admin powers
- Chill Capy `0x62e84217e353faee83b78a400c7b25f97712506c`: has an owner with admin powers
- Zap Zebra `0xfc61e9f8af6858f80c3ac9c17235055e34c50c44`: has an owner with admin powers
- Halving `0xfc29876fa700bacb0f925e258f61d0387f73cbb8`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

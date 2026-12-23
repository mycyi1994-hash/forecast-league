# Agent ID mint safety checker — 2026-12-23T22:53 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 141108059. 5319 contracts checked: 871 ask for value, 681 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- AgentSigil `0x57ca622dcadfd2fd02439ac8c24ff7f96332a025`: has an owner with admin powers
- Aerogent `0xa91d6303e5538c0c71af0df8cef62875a2600bfe`: has an owner with admin powers
- Pixel Laptop `0x273fc2c7705b23eb129e35ac8da26348e6fc4980`: has an owner with admin powers
- Logiphon `0x14fb2182311debfa3fa6edbe17278cd4ddbdb619`: has an owner with admin powers
- Juanpup `0x7fbedd1e2ef6e4765e8f72b2668e9f4a964600f7`: has an owner with admin powers
- LunaBirds `0xd514eb87c957514979360d9913e1bebcdd90129d`: has an owner with admin powers
- Zap Zebra `0xfc61e9f8af6858f80c3ac9c17235055e34c50c44`: has an owner with admin powers
- Agent Passport `0x199474bd345b87373f81f902ff5a957bd02bafee`: has an owner with admin powers
- Orbitty `0xe08289849427a82e336a64662bd951fca4de8d8e`: has an owner with admin powers
- Coffeeling `0x4b896313b21a1190f257f1560df03a22ccc77fdc`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

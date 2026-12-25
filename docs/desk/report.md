# Agent ID mint safety checker — 2026-12-25T19:49 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 141467311. 5319 contracts checked: 882 ask for value, 679 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Gungunglow `0x0982bebb146caa4d48b6bab61c0c455168317cc5`: has an owner with admin powers
- Niubimind `0x4b178cb11fbf417803b6abf525f14bd7f8719c51`: has an owner with admin powers
- Deepvane `0xdd682169a6699ea7fef7e6e15c727cf970c98d97`: has an owner with admin powers
- Glaciera `0x38850da344c7674470943a9091df1679f7e2a6d5`: has an owner with admin powers
- Bitsquire `0xb8cd018c8c381d200b02a391cdd181e86e18b791`: has an owner with admin powers
- Pengu `0x5aec03c90656743475810926b2b2bd443d5c26a4`: has an owner with admin powers
- AgentZENITH `0x699b6397986cc6c444069efe692023b1253dc26d`: has an owner with admin powers
- Bonsaic `0x93045c8c87a5caa7b8a014c8b01054b3d64df566`: has an owner with admin powers
- Starfishy `0x3f6e4fbd70a2055e5b040a7ae5262722abdb29a4`: has an owner with admin powers
- Hackercz `0xe8db60dd14375dc21b5ca7e993b347f698daca02`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

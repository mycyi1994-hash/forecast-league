# Agent ID mint safety checker — 2026-12-14T22:27 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 139377527. 5319 contracts checked: 871 ask for value, 675 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- ShadowSquad `0x0bc496bc51d14ae6c4a7003b05061323d4de9206`: has an owner with admin powers
- AgentGate Pioneer `0xb90669f8eca744aa13a8de5623c3d24dd5026cb9`: has an owner with admin powers
- Navigara `0x551f66b177dcc77f01f7503e90ba5dabf51e9dce`: has an owner with admin powers
- Jinlikoi `0x5bc7fb08441d7417b2bfe18de7e34c2e92aa8247`: has an owner with admin powers
- Niubimind `0x4b178cb11fbf417803b6abf525f14bd7f8719c51`: has an owner with admin powers
- Pixpad `0x7b601c3d2050b021b3bd9d650d421f3f98436ab3`: has an owner with admin powers
- Pumpkito `0xf1822144176ad13c5bccfe33a23129c37ca5bdcd`: has an owner with admin powers
- HUNT PASS `0x885128cf234c768f1353e2c1432d55873c6b67dd`: has an owner with admin powers
- Give `0x51454b837498fd291773e61c8f4b931d7dc140b9`: has an owner with admin powers
- ORYN `0x96135a41fa155752dc7154cdcaa480f2fbec1493`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

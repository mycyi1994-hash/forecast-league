# Agent ID mint safety checker — 2026-12-30T07:52 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 142330943. 5319 contracts checked: 882 ask for value, 679 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Swaptide `0x8f108fd15b80814584f79862f209f306b2e888fc`: has an owner with admin powers
- ShadowSquad `0x0bc496bc51d14ae6c4a7003b05061323d4de9206`: has an owner with admin powers
- Rotorix `0x8014cfc3255b53292aa26cd2851ee76bfb507311`: has an owner with admin powers
- ORYN `0x96135a41fa155752dc7154cdcaa480f2fbec1493`: has an owner with admin powers
- AgentForge Hero `0xa65944f2093e6dcfd1d1a7a4f6744f924068f878`: has an owner with admin powers
- AgentStreak `0x9ec470e39bd543d732daf06c5a01a825eca2bbc5`: has an owner with admin powers
- Vampirko `0x46fa92833621d0cc2c04eac9f68ed7436fc14c7a`: has an owner with admin powers
- Burgerly `0x27e956cf52222c9bb8eb2f46f320730b2005b7b2`: has an owner with admin powers
- PredictAgent `0x6d092dc6e61e59b6d5ff611c89375214e8b6b463`: has an owner with admin powers
- Dropnix `0xb95531eb859c556b7c9521a99b7b67ba12519564`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

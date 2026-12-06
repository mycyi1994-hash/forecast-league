# Agent ID mint safety checker — 2026-12-06T03:53 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 137694355. 5319 contracts checked: 862 ask for value, 687 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Waffleo `0x878d326a0d2ee26a636bd728c41c61568acf263d`: has an owner with admin powers
- 凤凰 Agents `0x92c7d62d737e7d53a6032b5c50126f388532a306`: has an owner with admin powers
- Orchidia `0x09bcdd97186f6f37521bd1b281d329e48ac54b89`: has an owner with admin powers
- AgentBadge `0x126af9585953004cbb9c5a0b37fc5616dd5f3b43`: has an owner with admin powers
- 404 `0xcf8d64926c7299192794f6bbfe733a8f211efe13`: has an owner with admin powers
- Tycoon City Plot `0x8d8c40695454563de87475ca92d1301ee090e437`: has an owner with admin powers
- Syntaxia `0xa9b060551764f3213a64a449fd3d06db3b8cbcff`: has an owner with admin powers
- Rugged Cash `0xa4a3907bbfb9a5f071efba30972783e6b0aadfab`: has an owner with admin powers
- Stitchvolt `0xaa911256fa3ca8f6cff699fc6190905261350cf0`: has an owner with admin powers
- Wojak World `0x798163b06b8908184497558264167e718fbc9e59`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

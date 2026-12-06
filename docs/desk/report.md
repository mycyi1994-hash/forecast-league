# Agent ID mint safety checker — 2026-12-06T08:25 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 137730568. 5319 contracts checked: 862 ask for value, 687 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- AgentStreak `0x9ec470e39bd543d732daf06c5a01a825eca2bbc5`: has an owner with admin powers
- Quackle `0x28826f929fc9d39667a4cbca1cef1a918e41e92f`: has an owner with admin powers
- Waffleo `0x878d326a0d2ee26a636bd728c41c61568acf263d`: has an owner with admin powers
- 凤凰 Agents `0x92c7d62d737e7d53a6032b5c50126f388532a306`: has an owner with admin powers
- Orchidia `0x09bcdd97186f6f37521bd1b281d329e48ac54b89`: has an owner with admin powers
- BeHand Pass `0xcd4af5a9ede5ef6f5138028adc9c152a1acb80ed`: has an owner with admin powers
- AgentBadge `0x126af9585953004cbb9c5a0b37fc5616dd5f3b43`: has an owner with admin powers
- 404 `0xcf8d64926c7299192794f6bbfe733a8f211efe13`: has an owner with admin powers
- Ravenhex `0xb44050254a25daa8077c14bbb20d0a595e6cece2`: has an owner with admin powers
- Spookdroidling `0x7e20f345435130af72733ce5742a6704b19cc574`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

# Agent ID mint safety checker — 2026-12-09T08:11 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 138304306. 5319 contracts checked: 873 ask for value, 682 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Rocketrix `0xbb05dd3fdf0f25c369ef90a715ac68d5622a7710`: has an owner with admin powers
- Orchidia `0x09bcdd97186f6f37521bd1b281d329e48ac54b89`: has an owner with admin powers
- Slothic `0x6f7dd097a9da053094c6a361e429ff4ff3da40c1`: has an owner with admin powers
- Contexa `0xd0cec431bfb88dff8a3b940f8a4f9c81c68bdbcb`: has an owner with admin powers
- Luna Phase Agents `0x5c04392641c81f1b69826e13d8f3f78c58464970`: has an owner with admin powers
- Spectrelle `0xc2c955bf4fd205939ce70c86324659e6b416d742`: has an owner with admin powers
- Fren Coin `0xb47927a5d065f034121722d82226fc56dd2cd908`: has an owner with admin powers
- AgentAtlas `0x234396e8cea9d0f011f2463efea57a3c5a42ac93`: has an owner with admin powers
- WORKER `0xbead62a6c6b9a43ece68645f2328e0ebd015dbf2`: has an owner with admin powers
- Swarmwick `0xd9f4296faa20ed0022911293081ade04b37a1b72`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

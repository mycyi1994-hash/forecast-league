# Agent ID mint safety checker — 2026-12-04T12:56 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 137382775. 5319 contracts checked: 861 ask for value, 662 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Saturndroid `0xb884dc59bbb4f66797f533e449546640b17549c8`: has an owner with admin powers
- Oathbots Pass `0x1bb3701da38d1572984cd200821d1162d6783435`: has an owner with admin powers
- Planetoid `0xe7f5939e8adc63481b203c6f86ad11a478309fc3`: has an owner with admin powers
- Brainwisp `0xf7527a3727b48052fbc5e1ff1ed62f6d349843a3`: has an owner with admin powers
- NeuralAtlas `0xce6392af7fd84e5aa8a77ed6636c45bf756dab94`: has an owner with admin powers
- Mangonite `0xad824d6b4852d9ee98a5d3ec46ae743a4f08beb7`: has an owner with admin powers
- AgentStreak `0x9ec470e39bd543d732daf06c5a01a825eca2bbc5`: has an owner with admin powers
- API `0x3181cd0216524d441346f75633568bc09e590b59`: has an owner with admin powers
- Marrowjest `0xfecf68a7856c246b222672ce730017ca236ee25a`: has an owner with admin powers
- Nonce Hunter `0x432fe04a7a77e62e771d3dfc941ff86217146407`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

# Agent ID mint safety checker — 2026-12-03T16:11 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 137218818. 5319 contracts checked: 872 ask for value, 659 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Periscopa `0x40cdf5515370f3605adba8e9510b0d3a5bc16cee`: has an owner with admin powers
- MORFO TRADE CARD `0xb22ac9b2ac90e77f342cba2cc38b28eb8c718186`: has an owner with admin powers
- AgentBeacon `0x879b0005d99c76ba8a201c50d978517c4caf874d`: has an owner with admin powers
- Bailansloth `0xd382652f9b9935b453fb46672e5acd7aecbcc829`: has an owner with admin powers
- 貔貅 Agents `0x5777c2f59c65003ddebb018517b09f7ba0691202`: has an owner with admin powers
- Seahorsa `0x74798228c7d4223029e3be6e44dd06b925b6154d`: has an owner with admin powers
- AgentSaiyan `0x96a977ed9aef3599ef3ff01b226762aaba6d21ec`: has an owner with admin powers
- AgentHaven Pass `0xf8118d518a228b704947ecf89c264b4f4f79ac5d`: has an owner with admin powers
- CantonTron `0x921150815bf267a17bb372e44e6e3f44a05f54af`: has an owner with admin powers
- QUORUMKIN `0xa4dab255cbd58b55948666c8d66b6583bf9d8e7e`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

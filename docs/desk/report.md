# Agent ID mint safety checker — 2026-12-11T15:02 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 138742787. 5319 contracts checked: 871 ask for value, 675 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Fren Coin `0xb47927a5d065f034121722d82226fc56dd2cd908`: has an owner with admin powers
- Animora `0x150699b44b36b542b9f954272bdd0ac3fdd9519b`: has an owner with admin powers
- Mindrift `0xd09052d690151702759481bbcb0eb5dbdc5f1eaa`: has an owner with admin powers
- Potionix `0xf7461c1965fe4aa0a4583556dd9da830f0af32ab`: has an owner with admin powers
- Castelle `0x22b30060c514c99f4386f74747aa71493808cd34`: has an owner with admin powers
- Agents NormiePunks `0xa233c45f881a6982647b63c61d7a5f9a3f90c5f4`: has an owner with admin powers
- AgentMirage `0xab0e8a3e05b846dcebf2c93fd5f8648b210ba7d4`: has an owner with admin powers
- Pixpad `0x7b601c3d2050b021b3bd9d650d421f3f98436ab3`: has an owner with admin powers
- Orchestrator `0x4f99a78a3006451f66000e10b2cd9131c5151b69`: has an owner with admin powers
- HUNT PASS `0x885128cf234c768f1353e2c1432d55873c6b67dd`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

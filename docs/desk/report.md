# Agent ID mint safety checker — 2026-12-17T00:59 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 139781364. 5319 contracts checked: 871 ask for value, 677 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Volt Wardens `0xf46ed98e467fc20709ec2b199882cd116b5c1cf4`: has an owner with admin powers
- Wraithmoth `0x6575c26173d8a18ad4823aaf3b0906de2ff1b568`: has an owner with admin powers
- Wailumbra `0xcb2029b9d788d595d68a7d0f702d15505390dd73`: has an owner with admin powers
- Cabinette `0xa8543350e5accacc780c9613bfa2fb9b52d3858e`: has an owner with admin powers
- Vampirko `0x46fa92833621d0cc2c04eac9f68ed7436fc14c7a`: has an owner with admin powers
- Servofarmix `0xf63623136e5f2a6cd8ce85d9f22ac46744df39b6`: has an owner with admin powers
- Cupcakia `0xe2ca00c356dbed58b289e0fad56b285c4214ca22`: has an owner with admin powers
- Tokenwick `0x3fd85ca8d7f250ef821353f521c0eb1e117f1b15`: has an owner with admin powers
- AgentAtlas `0x234396e8cea9d0f011f2463efea57a3c5a42ac93`: has an owner with admin powers
- Nodely `0x34fd32aeebc96ad2d402cc750eb4ea9ca7194080`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

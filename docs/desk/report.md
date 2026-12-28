# Agent ID mint safety checker — 2026-12-28T18:57 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 142035780. 5319 contracts checked: 882 ask for value, 679 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Hourglas `0xc2027f9407ea355eed5845bb5e653aeed671f212`: has an owner with admin powers
- Cipheragent `0xb967642f8a74565a19d399b8be3fe73b618017ce`: has an owner with admin powers
- Lambdwyn `0xca7a3faa22ac4abbf5528b41ac7d12b28651aa6b`: has an owner with admin powers
- Toolsmyth `0x42ac74c35d09c20e5dda06d1e65322f5e3c2cb60`: has an owner with admin powers
- Cupcakia `0xe2ca00c356dbed58b289e0fad56b285c4214ca22`: has an owner with admin powers
- Dinobyte `0xd713ddfd37b8ff759afaeedaedad632d1985ed9c`: has an owner with admin powers
- Servofarmix `0xf63623136e5f2a6cd8ce85d9f22ac46744df39b6`: has an owner with admin powers
- MindLantern `0xf63149103aeb2470a13fed40b66aae2ee05b8849`: has an owner with admin powers
- Rookling `0xe76a5bf585f9378b065d48f1a49d90ecf71ebeba`: has an owner with admin powers
- Burgerly `0x27e956cf52222c9bb8eb2f46f320730b2005b7b2`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

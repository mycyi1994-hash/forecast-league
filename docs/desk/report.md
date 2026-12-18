# Agent ID mint safety checker — 2026-12-18T21:56 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 140140860. 5319 contracts checked: 871 ask for value, 677 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Dreadnought `0x8d0619c59418ed042e43838bb6e83038303d27f6`: has an owner with admin powers
- Cherrix `0x1c0d898ebc3b2a8d8a39550765475ba1a0379839`: has an owner with admin powers
- Omegrid `0x4095f575f1aec7068ec0e542aaf20e44cd62e5d1`: has an owner with admin powers
- Synth `0xdc3b32abd7c618d33fd57a1ab95ecdd70065e785`: has an owner with admin powers
- 招财猫 Agents `0x349d8fbed5de52a4e5065e143797d7b92846be0e`: has an owner with admin powers
- Windmilly `0x2c9091f510742ce1e03dbf539fffe3603fb05ab3`: has an owner with admin powers
- Pumpkito `0xf1822144176ad13c5bccfe33a23129c37ca5bdcd`: has an owner with admin powers
- Bibi Labu `0xb7496daa943cc136a3f6c2c42147bb1849a6b1f3`: has an owner with admin powers
- NeverRug `0x24281ad1ed358d33b9be3bd83bf34a163a20132e`: has an owner with admin powers
- Donutopia `0x61dd30acfaf3eeb9348a2bb71bb5d8cc8a12fc08`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

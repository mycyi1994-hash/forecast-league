# Agent ID mint safety checker — 2026-12-13T13:18 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 139112689. 5319 contracts checked: 871 ask for value, 675 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Cogniplex `0xaf620aeac150a3c3122274f1d372a4a216719327`: has an owner with admin powers
- Cogentbyte `0xde94d86fdd2eeb66aaef837e43134a5d505dc39d`: has an owner with admin powers
- Nois Gate Badge `0xdbbc0362993beeda917ba961d4bdf092189b6620`: has an owner with admin powers
- Shadow Ghouls `0x99de10fc70ebeec6c32e108f48793459628b41a5`: has an owner with admin powers
- Mad Panda `0x5081b1d3fddcc74d14966a5b40998726f1f2e86d`: has an owner with admin powers
- Agentgeili `0xf89cedb1bbc3c11a4941e543ecf9f890788567f0`: has an owner with admin powers
- Vampirko `0x46fa92833621d0cc2c04eac9f68ed7436fc14c7a`: has an owner with admin powers
- Whalebyte `0xfe6528596e62ffe0a50ee52a155df39989b1be9a`: has an owner with admin powers
- Memorind `0xcc674040c93bf40403ce4f4b2683a376c97db177`: has an owner with admin powers
- Wuse `0x8db597b5805f072d379609152d5f77f09dd86c4e`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

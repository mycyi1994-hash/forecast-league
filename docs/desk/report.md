# Agent ID mint safety checker — 2026-12-16T08:07 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 139646573. 5319 contracts checked: 871 ask for value, 675 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Toolsmyth `0x42ac74c35d09c20e5dda06d1e65322f5e3c2cb60`: has an owner with admin powers
- Hotairo `0x68f1bca992c97849dc0dff2e7c769b0ebd175446`: has an owner with admin powers
- Give `0x51454b837498fd291773e61c8f4b931d7dc140b9`: has an owner with admin powers
- Shenlong `0xd823a14507af2507a670fac4ed08316db7dca553`: has an owner with admin powers
- Astragent `0x3d8d32959f93d77b359d2c1674cb75bb73306fa0`: has an owner with admin powers
- Block777 `0x47529cf66091beb0e8e0f78d5635e367473d52d5`: has an owner with admin powers
- Gelatoz `0x78a155b8a7c02d349c5b656d29bc81b173c4acb3`: has an owner with admin powers
- AgentGate Pioneer `0xb90669f8eca744aa13a8de5623c3d24dd5026cb9`: has an owner with admin powers
- 摇钱树 Agents `0x61c6b4fa11c055c88a138a640c41d48b009de73a`: has an owner with admin powers
- AgentZero `0xf10950edbee4c6acb93d36bc523a6400fc24f96c`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

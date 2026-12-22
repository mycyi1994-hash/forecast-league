# Agent ID mint safety checker — 2026-12-22T08:47 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 140803388. 5319 contracts checked: 871 ask for value, 681 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Pixel Sentinels `0x4e4e43f84e2e80716d03153f3c675e8e715fa698`: has an owner with admin powers
- AgentMint `0xf6593c8cb43b763f8dc731886467f80a134bebe9`: has an owner with admin powers
- Scootle `0xe21e1d687f128d4355e3ed6c8d1886060f8553c6`: has an owner with admin powers
- Rackfarm `0xe5ba385649a5655188f3a11916cb22da36d3517e`: has an owner with admin powers
- Astragent `0x3d8d32959f93d77b359d2c1674cb75bb73306fa0`: has an owner with admin powers
- Undead NFTs `0xc92bec9160506065e515b225721a749fad7664e9`: has an owner with admin powers
- Macronyx `0x2e7aa64bac710082bb0e84f4beb7c0cf668cfc29`: has an owner with admin powers
- TokenTinkerers `0x2303f9b21f81d81a3525f025445c6b2ac82c98ba`: has an owner with admin powers
- Analyxis `0x649d46c226978e56ce414e7d2a6d4035cefdf044`: has an owner with admin powers
- AgentisVox `0xe7b329fc7f8294f75baa40dd438940ba83b6168c`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

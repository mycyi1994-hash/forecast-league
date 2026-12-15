# Agent ID mint safety checker — 2026-12-15T16:51 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 139524465. 5319 contracts checked: 871 ask for value, 675 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Arachnoire `0x1b57835b37d66a382f8b1fbf03d06dfbdcc3b724`: has an owner with admin powers
- Block777 `0x47529cf66091beb0e8e0f78d5635e367473d52d5`: has an owner with admin powers
- AgentBadge `0x126af9585953004cbb9c5a0b37fc5616dd5f3b43`: has an owner with admin powers
- Jovibub `0x9e79f74987399bc7cda9c9a4df4176d19d95eece`: has an owner with admin powers
- Agent Fish `0x4c54c3d3cc77f2c9ece2452d5670a6cc2805534d`: has an owner with admin powers
- Nonce Hunter `0x432fe04a7a77e62e771d3dfc941ff86217146407`: has an owner with admin powers
- Agents NormiePunks `0xa233c45f881a6982647b63c61d7a5f9a3f90c5f4`: has an owner with admin powers
- NeverRug `0x24281ad1ed358d33b9be3bd83bf34a163a20132e`: has an owner with admin powers
- Slimelings `0x3815a26a6981baad0b850f7522b7a8bdddb6b70c`: has an owner with admin powers
- Sentrix `0xb7dce0412bb89de075413855875d1db31ac89e8f`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

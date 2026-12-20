# Agent ID mint safety checker — 2026-12-20T00:55 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 140356640. 5319 contracts checked: 871 ask for value, 677 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Candlewick `0x9a67e1fd6409b91bd9751206c81fdf37fc467ae6`: has an owner with admin powers
- Thundra `0xdd97b0a6680c6cf4880ce1759185418888e5f48f`: has an owner with admin powers
- AgentGate Pass `0x5b63bd45e61a2e6540548c3509b598b6384206c5`: has an owner with admin powers
- 404 `0xcf8d64926c7299192794f6bbfe733a8f211efe13`: has an owner with admin powers
- Arachnoire `0x1b57835b37d66a382f8b1fbf03d06dfbdcc3b724`: has an owner with admin powers
- Aurum Pass `0x9d78b216ae96060895837c60df84893cd5ac34f2`: has an owner with admin powers
- Scarabswarm `0x56f104af7363f46be548a73a6893bb330667eab0`: has an owner with admin powers
- Drumble `0x5eee62cf854db0043521d47055bd3b372dd5821a`: has an owner with admin powers
- AgentBeacon `0x879b0005d99c76ba8a201c50d978517c4caf874d`: has an owner with admin powers
- Saturnip `0xb257b3a30a795cad46ee4d25d0c730b10cad6b1e`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

# Agent ID mint safety checker — 2026-12-21T08:49 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 140611770. 5319 contracts checked: 871 ask for value, 680 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Kitesy `0x8cc691d0eef7870460e2886aa1075bf3468710a2`: has an owner with admin powers
- 404 `0xcf8d64926c7299192794f6bbfe733a8f211efe13`: has an owner with admin powers
- Grub `0xd28ee021621d777dd294600b4d5e60c74fbf95d5`: has an owner with admin powers
- Shroomlets `0xd0624b7ced1b822bca6359302c375d8ef700a7fe`: has an owner with admin powers
- Pumpkinagent `0xc9bf67564043573a06685205c4c5296d7d37bc74`: has an owner with admin powers
- Synth `0xdc3b32abd7c618d33fd57a1ab95ecdd70065e785`: has an owner with admin powers
- AgentSummit `0x37896f6e9b8a18e4fb2be1989fa8bb5a4247179d`: has an owner with admin powers
- Mandalux `0x99379aa511853e540473147322fefdaba7dae35e`: has an owner with admin powers
- Aerogent `0xa91d6303e5538c0c71af0df8cef62875a2600bfe`: has an owner with admin powers
- New Drop `0xb6407991b76e712d15edef06e125abcc730364f7`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

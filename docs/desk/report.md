# Agent ID mint safety checker — 2026-12-27T20:38 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 141857623. 5319 contracts checked: 882 ask for value, 679 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Alchemister `0x69037db8c6f237ecd9ab4b364d65c6dd05825dcb`: has an owner with admin powers
- Minerly `0x951b86dc309b26fbb149606647cc12f64f21ffff`: has an owner with admin powers
- Mempool `0xd3be54ae65f837d0646709ffbc2a5efb0b034846`: has an owner with admin powers
- Agent Owls `0x50b4bd215c409c975c940d5cf23b56d8f3ecfd3b`: has an owner with admin powers
- Spectrelle `0xc2c955bf4fd205939ce70c86324659e6b416d742`: has an owner with admin powers
- Macronyx `0x2e7aa64bac710082bb0e84f4beb7c0cf668cfc29`: has an owner with admin powers
- Pandaroo `0xb5ece9965b415e9ff5314c70fee07d83557b883f`: has an owner with admin powers
- AgentSigil `0x57ca622dcadfd2fd02439ac8c24ff7f96332a025`: has an owner with admin powers
- Agent ID Pioneer Badge `0x3e182ec2698aee0229281417d1410f65a66af237`: has an owner with admin powers
- Moon Cat `0x5effca57b078e5f86d686178ccb88bd840c2f6b8`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

# Agent ID mint safety checker — 2026-12-26T12:55 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 141604083. 5319 contracts checked: 882 ask for value, 679 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Synth `0xdc3b32abd7c618d33fd57a1ab95ecdd70065e785`: has an owner with admin powers
- Gungunglow `0x0982bebb146caa4d48b6bab61c0c455168317cc5`: has an owner with admin powers
- Hootfarm `0xd82ed99905416a4860d9ae46d39a862e30daebac`: has an owner with admin powers
- Pixel Sentinels `0x4e4e43f84e2e80716d03153f3c675e8e715fa698`: has an owner with admin powers
- PredictAgent `0x6d092dc6e61e59b6d5ff611c89375214e8b6b463`: has an owner with admin powers
- Orchestrator `0x4f99a78a3006451f66000e10b2cd9131c5151b69`: has an owner with admin powers
- WATER Cup `0xe246bd46dee32c99a6d30b67636778bc61d6c186`: has an owner with admin powers
- Pure Agent `0x1d4c1af75f173e6e4bed3b5960931496af135f51`: has an owner with admin powers
- Nvagent `0x28fe0dad54dbfc84d29cd48e88c27a82e76ff1c2`: has an owner with admin powers
- Chipbotcore `0xc6ee7c22c5bdd919f5775ab38c53bd86c167d56f`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

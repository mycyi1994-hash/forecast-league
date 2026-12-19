# Agent ID mint safety checker — 2026-12-19T14:04 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 140269878. 5319 contracts checked: 871 ask for value, 677 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Jade Vault `0x7eb92041aa3037e39baa88154f279e3d9f85c593`: has an owner with admin powers
- Compasyn `0xcd1bb8013e924e26ed4131a69304f2969c4f8d28`: has an owner with admin powers
- Big Bear `0x95fb2946ddb9341b4262684bd13982723069bcdb`: has an owner with admin powers
- Cosmofawn `0x9831577f7ee2257e9b0b5c9809ed53b00e6975b8`: has an owner with admin powers
- AgentSaiyan `0x96a977ed9aef3599ef3ff01b226762aaba6d21ec`: has an owner with admin powers
- SynthMinds `0x36e655717ba3fb01268b6069a88cc5d4a982ea15`: has an owner with admin powers
- Sentrix `0xb7dce0412bb89de075413855875d1db31ac89e8f`: has an owner with admin powers
- AgentAtlas `0x234396e8cea9d0f011f2463efea57a3c5a42ac93`: has an owner with admin powers
- Gourdmare `0x533c1838e4567b73a15979f33c4f21cff4886cda`: has an owner with admin powers
- Lambdwyn `0xca7a3faa22ac4abbf5528b41ac7d12b28651aa6b`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

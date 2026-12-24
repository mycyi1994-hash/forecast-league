# Agent ID mint safety checker — 2026-12-24T18:42 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 141266570. 5319 contracts checked: 882 ask for value, 678 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Spookdroidling `0x7e20f345435130af72733ce5742a6704b19cc574`: has an owner with admin powers
- Butterfli `0xc698186ce921ebc8d3b27e9f2e890ba785659a3b`: has an owner with admin powers
- Diamondo `0x58c96735342e5c2e8ba542e4aac2a1500cc769c6`: has an owner with admin powers
- Homunqul `0x5539dd54c00094cbd186f08aa2d8ff3a8c098dde`: has an owner with admin powers
- Plasmagent `0xa0e09358a022bff0a8dfbdead35fbf68b4daab08`: has an owner with admin powers
- Wailumbra `0xcb2029b9d788d595d68a7d0f702d15505390dd73`: has an owner with admin powers
- Tokenwick `0x3fd85ca8d7f250ef821353f521c0eb1e117f1b15`: has an owner with admin powers
- Wok Agent Badge `0x4de656203a7c533148fabf15ce77a558b8f3cb79`: has an owner with admin powers
- Hydrabit `0x1de7691d52ed394882a40ca058bf41df571d93c8`: has an owner with admin powers
- Starfishy `0x3f6e4fbd70a2055e5b040a7ae5262722abdb29a4`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

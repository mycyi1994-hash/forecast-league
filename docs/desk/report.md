# Agent ID mint safety checker — 2026-12-31T18:43 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 142609548. 5319 contracts checked: 882 ask for value, 679 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- AgentID Pass `0xf1ebbd2f505dc98d1e63e578b8780833f19f1158`: has an owner with admin powers
- Onigo `0x7c69c3de6658aea80922268c676123fe92250042`: has an owner with admin powers
- Agentgeili `0xf89cedb1bbc3c11a4941e543ecf9f890788567f0`: has an owner with admin powers
- Pixel Trump `0xde4a1ddb5876a34cdf911b39a36823a85e10f51b`: has an owner with admin powers
- Lucky Box `0xd08ef372b52c29255fed7004f59bf41571451894`: has an owner with admin powers
- Volt Wardens `0xf46ed98e467fc20709ec2b199882cd116b5c1cf4`: has an owner with admin powers
- HashHaunts `0x0ee89b62d0b19c6bf4ede98ac0542cd604b0e011`: has an owner with admin powers
- Fren Coin `0xb47927a5d065f034121722d82226fc56dd2cd908`: has an owner with admin powers
- Bobaloo `0x072109f54dcca581e45c6ff3516e6af9bdcbdc60`: has an owner with admin powers
- ONI `0x74bda11e34eb02121104ff38471d91fe1c37f81a`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

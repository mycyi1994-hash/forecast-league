# Agent ID mint safety checker — 2026-12-29T18:47 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 142226377. 5319 contracts checked: 882 ask for value, 679 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Endpoynt `0x9ca287f325070bc7978ee121effedb9bd18c72f2`: has an owner with admin powers
- Cipheragent `0xb967642f8a74565a19d399b8be3fe73b618017ce`: has an owner with admin powers
- Agent Drop Board Badge `0x027654e0dd61ccdfb7c4cb53cd7e5cf9d310196c`: has an owner with admin powers
- Lycan Agent Pass `0x81cf8356f354f8bb454200c0a8aaaa22131c7215`: has an owner with admin powers
- Lavendra `0xda238a95076e2ed9d751e92a0b1534e44a9bef2d`: has an owner with admin powers
- Agrifarm `0x37cfee3b63c36ca9ca27e268345daf9f4443d758`: has an owner with admin powers
- Pure Agent `0x1d4c1af75f173e6e4bed3b5960931496af135f51`: has an owner with admin powers
- Lanternix `0x4244cad16446982c6cf8881bc6b36f580e5794d6`: has an owner with admin powers
- Agent Miner `0xce67038f8703dff3aadaf77d41823b4b039c9446`: has an owner with admin powers
- Gourdgeist `0x6fadc6e18312a89faf39bef363f2eefe7f0fb70d`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

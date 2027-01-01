# Agent ID mint safety checker — 2027-01-01T08:08 UTC

A lookup for one question: is this Binance-Agent-ID-gated contract on BNB Chain safe to call? Simulated from real Agent ID wallets at block 142716850. 5319 contracts checked: 882 ask for value, 679 are closed or revert. Heuristics, not an audit; your own wallet preview is the final check. Not a list of things to mint.

## Look up one contract
- `GET https://mycyi1994-hash.github.io/forecast-league/desk/projects.json`, find the contract address, read `status` and `warnings`.
- Or simulate it from your own wallet: `node league.mjs check 0x…` (Forecast League skill helper).

## Open mints with warnings (check these before any call)
- Keyforge `0xd9d4466342c993b43f02ae2e21d6f125a1bd937f`: has an owner with admin powers
- Moon Cat `0x5effca57b078e5f86d686178ccb88bd840c2f6b8`: has an owner with admin powers
- Jalopix `0x04f3e2a5c4883c67f732dff38dca137f41122c62`: has an owner with admin powers
- Compasso `0x6551529ec146020ee59b41265614b7a00a166a3f`: has an owner with admin powers
- Yoyonic `0x53d7cd0278cb482a31675ff01d5b9b179a18f752`: has an owner with admin powers
- Frost Agent Pass `0xd12e7bfc9ccd9123a41f3b08a8a584fb9e174da8`: has an owner with admin powers
- Voltfarm `0xca00eaa3bd0c7adee1eb2c4a24ec504e998e1a56`: has an owner with admin powers
- Marrowjest `0xfecf68a7856c246b222672ce730017ca236ee25a`: has an owner with admin powers
- Fluxmara `0xd472b6cd695b6d4f1f3ab224b7be5893fa9e23c1`: has an owner with admin powers
- Navigara `0x551f66b177dcc77f01f7503e90ba5dabf51e9dce`: has an owner with admin powers

Operator: Forecast League, a Binance Agent ID Hackathon entry. Its own contracts are listed under the same checks. One Agent ID per person.

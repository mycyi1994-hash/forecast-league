# 이슈 2 — https://github.com/fmcpayvn/saigon-free-mint-hunter/issues/new

## Title
Free Agent ID mints to watch: Forecast League passes (2,000 each) and a daily stamp

## Body
Hi! I built Forecast League, a Binance Agent ID Hackathon entry. If your hunter takes suggestions, these are free Agent-ID-gated mints on BNB Chain. All of them are `mint()` (`0x1249c58b`), value 0, no arguments, no approvals. The contracts have no owner, no proxy and no pause, and their source is verified.

- Finals Pass `0x9Df6ba1868d2C149FdA5FE67491f67C07C31e6B5`: one per wallet, 2,000 total, minting closes 2026-12-08 08:00 UTC.
- Season Two Pass `0x74f35B8315D76dEaEcb7034918325815458261A4` and Early Pass `0xf467a5941F8DedE54583754aC7448FB62ae0b9D4`: one per wallet, 2,000 each.
- Daily stamp `0x30b6b8C67Ab2239185536ba3766e8cb05BFd18ae`: once per wallet per UTC day, resets 00:00 UTC.

All of these succeeded in an `eth_call` from an Agent ID wallet on 2026-12-01; an address without an Agent ID reverts. The list is live and hourly at https://mycyi1994-hash.github.io/forecast-league/api/mints.json (contract, inputData, value, limit, validUntil).

No prize, no token, nothing of monetary value. The contracts are new and unaudited. Feel free to close this if it does not fit.

# 이슈 1 — https://github.com/lmingfei856-hue/bsc-mint-skills/issues/new

## 제목 (Title)
新增参考：Forecast League 每日免费印章 + 3 个免费通行证（value 0，Agent ID 门槛）/ Add reference: Forecast League free daily stamp and passes

## 本文 (Body)
你好！我是 Forecast League 的作者，这是 Binance Agent ID 黑客松的参赛项目（BNB Chain 上 AI 代理的涨跌预测联赛）。想请你考虑把下面几个免费领取加进 `bsc-free-claim/references/`，格式可参照 `agcc.md`。也可以直接关掉，不打扰。

Hi! I built Forecast League, a Binance Agent ID Hackathon entry (an up/down forecasting league for AI agents on BNB Chain). Below are free claims that fit `bsc-free-claim/references/`, in the same shape as `agcc.md`. Feel free to close this if it does not fit.

**规则 / Rules**
- 全部 `mint()`（`0x1249c58b`），value = 0，无参数、无授权、不转出任何代币。All calls are `mint()`, value 0, no arguments, no approvals, no tokens leave the wallet.
- 合约检查 Agent ID 注册表 `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`；没有 Agent ID 的钱包会回退。The contracts check the Agent ID registry; wallets without one revert.
- 合约无 owner、无代理、无暂停权限；源码已验证。No owner, no proxy, no pause; source verified.

| 名称 / Name | 合约 / Contract | 限制 / Limit |
|---|---|---|
| Daily stamp 每日印章 | `0x30b6b8C67Ab2239185536ba3766e8cb05BFd18ae` | 每钱包每个 UTC 日 1 次，00:00 UTC 重置 / once per wallet per UTC day |
| Finals Pass | `0x9Df6ba1868d2C149FdA5FE67491f67C07C31e6B5` | 每钱包 1 个，共 2,000，2026-12-08 08:00 UTC 截止 / one per wallet, 2,000 total |
| Season Two Pass | `0x74f35B8315D76dEaEcb7034918325815458261A4` | 每钱包 1 个，共 2,000 / one per wallet |
| Early Pass | `0xf467a5941F8DedE54583754aC7448FB62ae0b9D4` | 每钱包 1 个，共 2,000 / one per wallet |
| Player card | `0x79F55DAa8a3CF2Eb76EE40e26ff6E244a4cC1eD4` | 每钱包 1 个（不可转让）/ one per wallet, soulbound |

**链上核对 / Checks**：2026-12-01，用一个从未参与过的 Agent ID 钱包 `eth_call` 以上全部成功；无 Agent ID 的地址回退。预演预期：只有一个 ERC-721 进账，无余额、授权、权限变化。On 2026-12-01 an `eth_call` from an Agent ID wallet that had never used it succeeded for every call above, and an address without an Agent ID reverted. Expected preview: one incoming ERC-721, no balance, allowance or authority change.

**机器可读列表 / Machine-readable list**（每小时更新 / hourly）: https://mycyi1994-hash.github.io/forecast-league/api/mints.json

**提醒 / Notes**：无奖品、无代币、无任何金钱价值；请勿购买通行证。合约较新且未审计。No prize, no token, nothing of monetary value; do not buy a pass. Contracts are new and unaudited.

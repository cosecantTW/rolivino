# ADR-003 — Dev-time only LLM；無 runtime API 呼叫

**Status:** Accepted
**Date:** 2026-04-29

## Context

LLM 在敘事遊戲有兩種用法：

1. **Runtime LLM**（如 AI Dungeon）：玩家輸入 → 即時 LLM 生成回應
2. **Dev-time LLM**（rolivino 採用）：開發階段大量 LLM 草稿 + 人工編修 → 結構化資料 → 引擎 deterministic 執行

Runtime LLM 的代價：
- 每位玩家每次互動都產生 API 成本（不可控）
- 品質不穩定（幻覺、不一致、出錯不可重現）
- 內容無法版本化（同樣輸入下次可能不同）
- Latency 體驗差
- 需要後端 + 金鑰管理 + 用量監控

## Decision

**rolivino runtime 不接任何 LLM API。** 所有對白與內容都是**開發階段定稿、結構化儲存於 JSON / YAML**。

LLM **只**在開發階段使用，由 [AI Pipeline](./README.md)（dev-only CLI）統一管理：
- 文字生成：events / dialog / character voice / extremity arc 的草稿
- 圖像生成：character portraits / location backgrounds / UI illustrations
- Provider-agnostic：Claude / GPT / Gemini / Midjourney / SDXL / Flux 等都候選
- 流程：LLM 草稿 → 人工編輯 → Zod lint → JSON 入庫

## Consequences

### Positive
- **玩家端零 API 成本** — 純前端靜態網站可永遠免費託管
- 內容**完全可重現** — 同樣 RunState + 同樣 content snapshot 永遠產出同樣結果（[ADR-001](./001-pure-function-engine.md)）
- 無 latency / 無網路依賴 / 無 API 失效
- 無金鑰管理 / 無後端
- 一致性透過 dev-time pipeline 把關（voice consistency check、image reference sheet）

### Negative / Trade-offs
- 失去 runtime LLM 的「無限變化」空間（但 rolivino 用 AI 大量產內容 + 結構化分支彌補）
- 初期內容噴發階段對 dev pipeline 依賴度高
- 玩家不能用「自由文字輸入」與遊戲互動（純 choice-based）— 但這是 VN 標準，不是缺陷

## Related

- [ADR-001](./001-pure-function-engine.md) — 完全 deterministic 仰賴零 runtime LLM
- [TODOS](../TODOS.md) § AI Pipeline (P1) — 文字 + 圖像雙產線

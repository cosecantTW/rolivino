# ADR-001 — Pure-function engine + Replay log + Single-slot autosave

**Status:** Accepted
**Date:** 2026-04-29

## Context

引擎需要決定核心狀態演進的範式。兩條路：

1. **Imperative**：Resolvers 直接 mutate RunState。簡單、直覺、寫起來快
2. **Pure-function**：`(state, intent) → newState`，所有 state 變更都是純函式輸出；Intent 自動 log

rolivino 的目標特性 = roguelike 重玩 + 跨輪比較 + ending 完成度 + AI 大量內容 + 長期 balance 調校 + 通常為小團隊或一人開發。

這些特性**全部受益於 pure-function 設計**：deterministic、test-friendly、autosave 免費、time-travel debug、replay 自帶能力。小團隊 + AI-augmented dev 的脈絡下，**debug 成本是頭號殺手**。

同時，引擎預設遵循 roguelike 純度（no rewind / no save-scum），持久化模型必須對齊：autosave 是 resume-only 的單槽，不是 save-slot UI。

## Decision

引擎採 **pure-function reducer 設計**：

```typescript
type RunState = {/* ... */};
type Intent = {/* tagged union */};

function reduce(state: RunState, intent: Intent): RunState
```

**所有 state mutation 都包成 Intent**。Resolvers 是 pure functions over (state, content)。

**Replay log** 自動記錄每個 Intent；`RunState_n = reduce(initial_state, [intent_1, ..., intent_n])`。

**持久化模型**：
- 當前 run **單槽 autosave**（每個 Intent 應用後立即覆寫）
- Meta（跨輪累積）獨立持久層、永久保留
- **沒有 save-slot UI**；玩家只有「繼續 / 結束目前 run / 開新 run」三條路徑
- Replay log 是 dev tool / share-run 用，**不開玩家側 rewind 介面**

## Consequences

### Positive
- 任何 bug 秒變 regression test（Intent log 重現）
- Autosave 幾乎免費（每次 reduce 後 persist 即可）
- Time-travel debug：dev tool 可拖時間軸看任意 turn 的 state
- 未來「分享 run」（玩家分享 Intent log）成本接近零
- 跟 React + Zustand（ADR-005）的 reducer pattern 對齊
- 對齊 roguelike 純度：玩家不能 save-scum 也不能 rewind（Intent 只能 forward apply）

### Negative / Trade-offs
- 前期 schema 工夫多 ~15-20%（每個 mutation 都得包成 Intent）
- 所有 mutation 點都得走 reducer，新人上手有「全 immutable」學習成本
- 需要 dev-time replay-drift sanity check 機制

## Related

- [ADR-002](./002-five-layer-architecture.md) — Mechanics 層的 Resolvers 都是 pure functions
- [ADR-005](./005-tech-stack.md) — Zustand 對 pure-function reducers 友善

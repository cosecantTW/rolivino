# ADR-002 — 五層架構（Universe → Content → State → Meta → Mechanics）

**Status:** Accepted
**Date:** 2026-04-29

## Context

「敘事 roguelike 引擎」需要支援：
1. **抽換 Universe**：完全不同題材、節奏、規模的作品共用同一份引擎程式碼
2. **增量擴充**：同 universe 內事後追加角色 / 劇情 / 場景，不需改既有檔案
3. **內容與邏輯分離**：所有內容以結構化資料儲存，引擎只負責讀取與運行

需要一個能承擔這三條的分層架構。

## Decision

採五層架構，每層只依賴下層：

```
┌─────────────────────────────────────┐
│  Mechanics（機制：回合循環、觸發）    │  ← 程式碼
├─────────────────────────────────────┤
│  Meta（跨輪持久狀態）                 │  ← 玩家進度
├─────────────────────────────────────┤
│  State（單輪狀態）                    │  ← 當前 Run
├─────────────────────────────────────┤
│  Content（角色、場景、事件、情報）     │  ← 可增量擴充
├─────────────────────────────────────┤
│  Universe（設定根：規則集）            │  ← 可整套替換
└─────────────────────────────────────┘
```

### 各層職責

- **Universe**：定義整個世界規則 — 回合單位 / 個性軸 / 名聲圈子 / 資源類型 / 全域常數 / **theme 對應**（[ADR-004](./004-dynamic-theming-primitive.md)）
- **Content**：所有可增量擴充的內容（characters / locations / actions / events / items / achievements / endings / shops）
- **State**：單輪 RunState — 動態屬性、關係、名聲、資源、帶入情報、進度旗標、Intent log
- **Meta**：跨輪持久 PlayerProgress — 解鎖成就 / 已解鎖 item 庫 / 已解鎖 endings / run_history / universe_completion
- **Mechanics**：引擎程式碼 — Reducer + 子 resolvers（ConditionEvaluator、EffectApplier、EventTriggerResolver、PersonalityResolver、ThemeResolver、EndingResolver、RngResolver、ContentHasher）。**全是 pure functions**（[ADR-001](./001-pure-function-engine.md)）

### 嚴格規則

引擎程式碼裡**絕對不能出現特定設定詞彙**（「週」「大學」「社團」等）。
- ❌ `function isExamWeek(turn: number): boolean { return turn === 17 || turn === 35; }`
- ✅ `function getCurrentPhase(turn: number, universe: Universe): string`

## Consequences

### Positive
- 第二作換 universe 只需改 Universe + Content 層（理論上 0 行 Mechanics 變更）
- 增量擴充：新增 NPC / 事件 / 場景只是加 JSON 檔，引擎自動納入 trigger pool
- Pure-function Mechanics 層極易測試
- Universe 是整套規則，Content 是規則內的物件 — 概念清晰

### Negative / Trade-offs
- 抽象前置成本：types.ts 必須先設計完整才能有效寫程式
- 寫第一作時容易忍不住「為了方便先寫死」 — 需要紀律
- 第二作 ship 之前無法實證泛化品質

## Related

- [ADR-001](./001-pure-function-engine.md) — Mechanics 層 Resolvers 是 pure functions
- [ADR-004](./004-dynamic-theming-primitive.md) — Theme 透過 Universe 層資料化
- engine_design.md — 完整 type 定義

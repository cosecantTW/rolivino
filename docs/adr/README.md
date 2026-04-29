# Architecture Decision Records — rolivino engine

每個 ADR 紀錄一個重要的**引擎層**架構決定 — 為什麼這樣選、考慮過什麼替代方案、後果是什麼。

## 索引

- [ADR-001 — Pure-function engine + Replay log + Single-slot autosave](./001-pure-function-engine.md)
- [ADR-002 — 五層架構（Universe → Content → State → Meta → Mechanics）](./002-five-layer-architecture.md)
- [ADR-003 — Dev-time only LLM；無 runtime API 呼叫](./003-no-runtime-llm.md)
- [ADR-004 — 動態配色 as 引擎 primitive（CSS tokens + universe-defined themes）](./004-dynamic-theming-primitive.md)
- [ADR-005 — Tech stack: Bun + React + Zustand + Biome + Vite](./005-tech-stack.md)

## 格式

Michael Nygard 風格緊湊版：**Context → Decision → Consequences → Related**。

## 修改規則

ADR 一旦 Accepted 就**不就地修改**。要改就 supersede（新 ADR 取代舊的，舊的 status 改為 Superseded by ADR-NNN）。

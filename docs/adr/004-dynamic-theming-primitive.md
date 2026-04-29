# ADR-004 — 動態配色 as 引擎 primitive

**Status:** Accepted
**Date:** 2026-04-29

## Context

引擎使用者可能希望介面**隨玩家最近一輪 trajectory 變色** — 例如校園主題下，書呆路線時介面是圖書館氛圍、派對王時介面是夕陽橙；科幻主題下，服從派 vs 反叛派需要完全不同 palette。這是「世界記得你變成什麼樣的人」這個鉤子的視覺承擔。

問題：這應該是**遊戲層**特有功能，還是**引擎層**的 primitive？

考量：
- 不同 universe（校園 / 科幻 / 職場 / 奇幻）的 trajectory 對應的 palette 完全不同
- Theme 的**機制**（CSS token 系統 + 切換時機 + settings 鎖定）每個遊戲都一樣
- Theme 的**對應內容**（哪個 trajectory 對應哪個 palette）每個遊戲不同

這是經典「機制 in engine, 內容 in universe」分割。

## Decision

**動態配色作為引擎 primitive**，但 theme palette 內容由 universe 資料定義：

### 引擎側提供
- **CSS variable token 系統**：所有 UI 顏色 / 字體 / spacing 透過語意 token（`--color-bg` / `--color-fg` / `--color-accent` / `--color-elevation` 等）
- **`ThemeResolver`** module：年末根據 PlayerProgress 最近一次 ending trajectory + universe.themes 映射計算當前 theme
- **切換時機**：theme **只在 year-end ending 結算後切換**（不是 mid-run 即時）— 維持 roguelike 純度，避免「看顏色就知道自己往哪走」破壞探索感
- **切換動畫**：年度回顧結束、回主選單前 1.5 秒 cross-fade
- **Settings 介面**：玩家可手動鎖定一個 theme（無障礙友善）

### Universe 側提供（資料層）
```typescript
// universe.json
{
  themes: {
    [trajectory_id: string]: {
      tokens: {
        bg: '#1a3a2e',
        fg: '#f5f1e8',
        accent: '#b8853a',
        // ...
      }
    }
  }
}
```

### 預設 fallback
未解鎖任何 ending 的玩家、settings 鎖定為 default 的玩家：使用 universe 定義的 `themes.default`。

### 與 roguelike 純度配合
切換限制在 year-end 是維持 [ADR-001](./001-pure-function-engine.md) 提到的 roguelike 純度 — 玩家不能透過「看 UI 顏色」就推測自己當輪走向，避免機制可見性破壞探索感。

## Consequences

### Positive
- 第二作開工時直接使用同一 theme system，只換 palette 內容
- 「校園記得你」/「艦船記得你」/「魔法學院記得你」這個鉤子在每作都自動兌現
- CSS token 從第一天就要這樣寫，沒有 retrofit 成本
- Roguelike 純度維護：theme 不在 run 中即時跟隨個性向量（避免「機制可見性」）

### Negative / Trade-offs
- 增加引擎抽象層（ThemeResolver、CSS token spec）
- DESIGN.md 必須定義語意 token 而非 hex 值
- 第一作必須至少設計 5 套 theme palette（書呆 / 社交 / 戀愛 / 極端 / 中道）才看得出效果

## Related

- [ADR-002](./002-five-layer-architecture.md) — Theme 透過 Universe 層資料化體現「機制 in engine, 內容 in universe」原則
- [ADR-001](./001-pure-function-engine.md) — Year-end 限制配合 roguelike 純度

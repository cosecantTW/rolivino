# ADR-005 — Tech stack: Bun + React + Zustand + Biome + Vite

**Status:** Accepted
**Date:** 2026-04-29

## Context

引擎需要選定核心 tech stack。小團隊 + AI-augmented 開發脈絡下，重要因素：

- **Tooling 速度**（CI / dev iteration）
- **Ecosystem 規模**（AI 程式輔助的訓練資料密度、套件可用性）
- **與 pure-function reducer pattern 的契合度**（[ADR-001](./001-pure-function-engine.md)）
- **Replay log 模式的友善度**

## Decision

### Frontend framework + state container
**React + Zustand**

替代方案考慮過：
- React + Jotai（atoms）：對細粒度更新美，但對 replay log 模式不如 Zustand 直觀
- Solid + Signals：效能最好，但 ecosystem 較小、CC 對 Solid idiom 訓練覆蓋較弱
- Svelte 5（runes）：開發體驗佳，但 Svelte 5 太新、ecosystem 同 Solid 問題

### Runtime / package manager / test runner
**Bun**（runtime + package + test）

### Build tool
**Vite**（dev server + bundler）

考慮過 Bun all-in（包括 bundler），但 Vite 的 dev HMR 完整度仍然優於 Bun bundler，VN 開發極依賴 hot reload。

### Lint / format
**Biome**（取代 ESLint + Prettier）

### TypeScript 嚴格度
`--strict --exactOptionalPropertyTypes --noUncheckedIndexedAccess`

### 內容驗證
**Zod**（schema validation + 自動 type 推導）

## Consequences

### Positive
- Bun 一站式速度極快（CI 啟動時間短）
- Biome 比 ESLint + Prettier 設定簡單、速度快數十倍
- React 最大 ecosystem，AI-assisted dev 對 React 的訓練覆蓋極高
- Zustand 對 pure-function reducers 友善（直接 return new state）
- DevTools 完整（Zustand 有自帶 devtools middleware）

### Negative / Trade-offs
- React 對重渲染敏感（但 VN 渲染負擔本來就低，無實際影響）
- Biome 對某些 React 邊緣 lint rule 覆蓋不及 ESLint
- Bun ecosystem 比 Node 略小（但 VN 用不到偏門套件）

## Related

- [ADR-001](./001-pure-function-engine.md) — Zustand 的 reducer pattern 直接對齊 pure-function 設計
- [TODOS](../TODOS.md) § Pure-function engine 骨架（v1）

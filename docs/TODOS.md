# rolivino — Roadmap & TODOs

> **rolivino** = roguelike-visual-novel 引擎。本檔記錄引擎層的工作清單。第一個搭載 rolivino 的遊戲是 **Recursive College**（reference implementation，在獨立 repo）。

---

## v1（MVP 前必做 — 可同步進行）

### [DONE] Pure-function engine 骨架（types.ts + Reducer + Replay log）
- 14 type files + reducer with all 10 intents + Zod schemas
- 148 tests covering reducer / condition / effect / event / ending / achievement / theme / hashing / lint
- See `src/engine/` + `src/types/`

### [DONE] Content lint CLI（`bun run lint:content`）
- Basic load + crossref via `content_loader.ts`
- Deep lint（recursive id refs / personality passive rule / loadout gating / companion effect rule / shop rules / scene speaker / score_formula / custom handlers / optional asset path）via `content_lint.ts`
- CLI: `bun src/cli/lint_content.ts <content-dir>`

### [DONE] Example universe（3-turn micro-test universe）
- `test/fixtures/micro_universe`：2 chars / 2 locations / 4 actions / 2 events / 1 item / 3 endings
- Demo: `bun src/cli/demo_playthrough.ts test/fixtures/micro_universe`

### [P1] Web UI（v1）
- **What**: 玩家用瀏覽器跑 rolivino。前端 Bun.serve + HTML imports + React，重用既有 reducer / loader / resolver
- **Why**: 目前只有 CLI；產品形態是 VN，必須有可玩 web 版才能驗證 UX
- **Depends on**: 引擎核心（已完成）
- **Effort**: M
- **Phases**: (a) shell + main menu + pre-run flow → (b) in-run HUD + map + action sub-menu → (c) event renderer（scenes + choices + portrait swap）→ (d) run-end ceremony + Codex 簡版

### [P2] Silent forced/natural event playback in web UI
- **What**: Forced events 沒帶 choices 時，engine 直接 apply outcomes 不 pause；目前 web UI 不會把 scenes 播給玩家看
- **Why**: 即使沒有選項，叙事 scene（如 `ev_finale_reflection`）仍需呈現給玩家；否則玩家錯過叙事節拍
- **How**: InRunShell 追蹤 `event_log` 增長，將新增的非-paused 事件依序排入 DialogBox 播放佇列（與 action.result_scenes 共用 transient 流）
- **Effort**: S
- **Note**: reducer 已正確發事件並寫 log；純前端工作

### [P2] PNG → WebP optimize CLI
- **What**: `bun run optimize:assets <universe-dir>` 把 PNG 轉 WebP（q=82/85，alpha 留 lossless）並在 pack 時驗 file-size 預算
- **Why**: 目前 codex 出的 PNG 單張 2.5–3 MB，5+16+5 張一個 universe 即超 60 MB 首載
- **Depends on**: 規格已凍結於 `docs/image_spec.md`（v0 Compression section）
- **Effort**: S

### [P1] Schema migration registry 機制
- **What**: `SaveLoader` 偵測 `schema_version` 不一致 → 查 migration registry → 套用 vN→vN+1 鏈式 migrators
- **Why**: 內容更新後玩家舊存檔不能 break
- **Effort**: S
- **Context**: 每次 schema bump 必須提供 migrator + round-trip test。Universe content_version 由 CI 自動 bump

### [P1] AI 文字 pipeline（provider-agnostic dev CLI）
- **What**: `prompts/text/` templates；`runLLM(prompt, provider)` 抽象；voice consistency check
- **Why**: 內容噴發期沒它會卡 4-6 週
- **Effort**: M
- **Context**: Provider Claude / GPT / Gemini 都要支援；不寫死

### [P1] AI 圖像 pipeline（provider-agnostic dev CLI）
- **What**: `prompts/image/` style anchor + character reference sheet（face lock / IPAdapter）+ location reference + portrait state generation；`runImage(prompt, provider, refs)` 抽象
- **Why**: 引擎假設視覺資產可全 AI-generated；圖一致性是 #1 製作風險
- **Effort**: M-L
- **Context**: 簡易版：固定 seed + ref image。進階版（ControlNet workflows / ComfyUI）→ v1.5
- **Depends on**: 視覺風格 anchor（由 reference implementation 提供，例：Recursive College 的 DESIGN.md）
- **Stable contract**: 解析度／長寬比／路徑慣例已凍結於 `docs/image_spec.md`；可在 pipeline 落地前先以該 spec 委託 codex 出圖

### [P1] Universe Authoring Guide
- **What**: `docs/AUTHORING.md` — 「如何寫一個 Universe」的開發者文件
- **Why**: 新 universe 開工時的入門禮物；證明引擎泛用性的書面合約
- **Effort**: S
- **Depends on**: types.ts 穩定

### [P1] ADR 系統 for 引擎決定
- **What**: `docs/adr/` 資料夾；每個重大引擎決定一篇 ADR
- **Why**: 引擎演進過程的決策歷程要可追溯
- **Effort**: S

---

## v1.5（v1 ship 後 ~2 個月）

### [P1] Aggregate stats backend 框架
- **What**: 引擎側 hook + 資料 schema 對齊；後端最小：單 endpoint 接收 anonymous run-end summary、aggregate by (universe_version, ending_id)
- **Why**: 提供類似「N% of players unlocked this ending」這種 player-experience 向 aggregate stats 框架
- **Effort**: M
- **Platform 候選**: Supabase / Vercel KV / Cloudflare D1
- **Context**: v1 已預留 schema shape；v1.5 才接後端

### [P1] Image consistency advanced tooling
- **What**: ControlNet workflows / ComfyUI 整合 / 進階 face lock；character drift detection（pipeline 自動跑 face similarity score）
- **Why**: v1 簡易版 face lock 在角色多事件下會 drift；advanced 版才壓得住
- **Effort**: M-L
- **Depends on**: v1 image pipeline

### [P2] Replay sharing infra
- **What**: 玩家匯出 Intent log + content snapshot ID；他人匯入後可 replay 那輪
- **Why**: Pure-function 設計天然支援；社群分享自帶能力
- **Effort**: S（基礎設施已備）

### [P2] Cross-browser test 框架
- **What**: Playwright matrix 加 Firefox + Safari
- **Why**: v1 Chromium-only
- **Effort**: S

### [P2] PWA / install-to-home 支援
- **What**: manifest.json + service worker（最小快取策略，不離線）
- **Effort**: S

### [P2] Adversarial QA fuzz suite
- **What**: 隨機產生 1000 條 malicious Intent；malformed content lib；malicious save import → 全部不能 break
- **Why**: v1 已含基本 hostile 測試，pro 級壓力測補
- **Effort**: M

---

## Agent Mode Extensions（v1.5+）

### [P2] inject_content Intent
- **What**: 新 Intent kind 支援動態注入 events/characters/locations/items/achievements/endings 進 ContentLibrary
- **Why**: Agent universe（LLM 動態產內容）支援
- **Effort**: M
- **Depends on**: layered ContentLibrary + Zod runtime validation
- **詳見**: `engine_design.md` § Agent Mode Extensions

### [P2] Layered ContentLibrary（base + dynamic）
- **What**: ContentLibrary 改為 base/dynamic 雙層；merged view；id 衝突時 dynamic 覆寫
- **Why**: 同上
- **Effort**: S（schema 已預留）

### [P2] Agent observer module（external）
- **What**: 外部 orchestration 模組訂閱 reducer 結果、決定何時 invoke LLM、構造 prompt、收回應、餵 inject_content
- **Why**: 同上
- **Effort**: L

### [P2] Inject-time Zod validation
- **What**: inject_content payload 進 reducer 前跑 Zod + ID resolution + lint
- **Why**: 防 LLM 產 invalid 內容污染 ContentLibrary
- **Effort**: M
- **Depends on**: content lint CLI 重用

### [P2] CausalityNote
- **What**: RunState.causality_notes[] 紀錄重要 state 變動的 narrative 因果
- **Why**: Year-end ceremony 的「為什麼變這樣」敘述（取代 naive top-N 摘要）
- **Effort**: S（schema） + M（內容遷移）

### [P2] Dynamic Casting (CastRole)
- **What**: Event.cast_roles 機制；engine 在 scene playback 前依 score_formula 解析 role → character
- **Why**: 通用 storylet（party events / 系統 filler）；多 NPC universe 必要
- **Effort**: M
- **Depends on**: ADR before implementation

### [P3] Authoring DSL
- **What**: 寫 events 用更 friendly 語法、compile 成 canonical JSON
- **Effort**: M-L
- **Depends on**: JSON schema 穩定（v1 完成後）

### [P3] Theme similarity dev tool
- **What**: dev CLI 對 events 做 embedding similarity check、flag 重複
- **Effort**: S（用既有 LLM API）

### [P3] Background NPC alibi generation
- **What**: dev tool 為背景 NPC 生成 detailed backstory cards
- **Effort**: M

---

## v2+（長期）

### [P1] 第二 universe 驗證引擎泛用性
- **What**: 用「換 `universe.json` + 換 `content/`」+ <20% 引擎 patch 完成不同題材的作品
- **Why**: 這才是引擎泛用性的真正試金石
- **候選 universe**: 科幻艦船 / 職場新創 / 奇幻學徒
- **Note**: 第二作會是新 game repo

### [P2] 內容包系統（Universe pack as SKU）
- **What**: Universe 可以打包成獨立 distributable
- **Why**: 開放潛在內容生態
- **Effort**: M
- **Depends on**: 至少 2 個 universe 存在

### [P2] i18n 框架
- **What**: 引擎側 i18n hooks（內容欄位 string-id 對應；多 locale 載入）
- **Effort**: M
- **Note**: 引擎只提供 framework；翻譯本身在 game repo

### [P3] WCAG AA 引擎側 primitives
- **What**: 引擎側 a11y primitives（announce hooks、focus 管理、reduced-motion utility）
- **Effort**: M
- **Note**: v1 已含基本（鍵盤、reduced-motion、文字大小）

### [P3] Spectator framework / OBS overlay primitives
- **What**: 引擎側 StateExporter + spoiler-safe filter；具體 overlay 在遊戲 repo
- **Effort**: S（StateExporter） + M（overlay primitives）

---

## 引擎品質 / 開發者體驗（持續）

- [P2] Replay scrubber dev tool 強化（時間軸 UI、state diff highlight、intent flag filter）
- [P2] Engine API reference docs 自動生成（從 types.ts JSDoc）
- [P3] 引擎 storybook（每個 Resolver 視覺化展示輸入輸出）
- [P3] Engine performance regression suite（benchmark 場景）
- [P3] Example universe（3-turn micro-test universe 作為 demo + 自動化測試 fixture）

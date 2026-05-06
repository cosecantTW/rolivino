# Codex Review — Response & Conclusions

回應 `codex_review.md`（2026-05-06）。本文件記錄每個 gap 的決定、rationale，以及待執行的修改清單。

---

## TL;DR

**5 個 solid points 全部成立**——架構方向對。

**10 個 blocking gaps：**
- 7 個 actionable fix（直接改）
- 1 個 doc-only（runtime_flow.md 撰寫）
- 1 個 已有決定，僅 record rationale（Intel）
- 1 個 governance rule（doc）

**10 個 questions** 全部有定論。

修改後**架構鎖定**，可進入實作（C：reducer + lint + test 框架）。

---

## Solid Points 接受清單

| Point | 認同 |
|---|---|
| 五層架構是對的 | ✅ |
| Pure reducer + intent log 是強核心 | ✅ |
| Passive personality gating 是好的 authoring rule | ✅ |
| EndingResolver 形態可行 | ✅ |
| Theme 作為引擎 primitive 合理 | ✅ |

---

## Gap 1 — Docs/Types drifting

### 決定：以 `src/types/*.ts` 為 canonical

`engine_design.md` 是初始 spec，預先於 type 演進。將被改寫以匹配當前 types：
- `trigger_conditions` → `trigger: Condition`
- 移除 `priority`、`outcomes.achievements_check`
- `intel_slots_per_run` → 移除（已 demote）
- 個性 sliding window → asymmetric resistance
- Protagonist extends Character → 單一 Character 含 optional 主角欄位

### 修改

- ✏️ Rewrite `rolivino/docs/engine_design.md` 全文（以 src/types 為依據）
- ✏️ Audit recursive_college docs：搜尋 "Intel" 字串並改為 "Item"（如有）

---

## Gap 2 — Event arbitration

### 決定：不加 priority；用階段化 deterministic 解析

```
Turn-start phase
  1. Refresh resources（per_turn 補充 + per_turn modifiers 套用）
  2. Drain pending_event_queue（FIFO，無條件 fire；queued events skip trigger eval）
  3. Forced events scan
     - 篩 trigger 滿足者
     - **全部 fire**，依 event id 字典序
     - 每 fire 後 state 已更新（後續 forced 看的是 post-effects state）
  4. Natural events scan
     - 篩 trigger 滿足者 + probability roll
     - **每 turn-start 至多 fire 1 個**（避免一次塞太多）
     - 取通過篩選者中 event id 字典序最小的

After-action phase
  1. ActionExec → effects（依 effects 陣列順序套用）
  2. Drain pending_event_queue（同 turn-start step 2）
  3. Natural events scan
     - 同 turn-start step 4
     - **每 action 至多 fire 1 個 natural event**
  4. Achievement evaluation（每個有 unlock_conditions 的 achievement 重評）

Cross-cutting
  - 多個 events 同時通過：依 event id 字典序穩定 tie-break
  - 文件順序不影響行為（loader 依 id 排）
```

### 修改

- ✏️ Write `rolivino/docs/runtime_flow.md` 含完整解析規則
- 引擎不需新欄位（解析規則只是行為合約）

---

## Gap 3 — Companion-relative effects

### 決定：加 `_companions` (複數) variants 到 Effect

```typescript
| { kind: 'relationship_add_companions'; amount: number }
| { kind: 'relationship_set_companions'; value: number }
```

語意：套到 `RunState.action_log[-1].companion_character_ids` 的所有角色。0 個 companions = no-op；多個 = 全部套用。

「relationship_set_companions」較罕用但保留對稱。

未來可加 `flag_set_per_companion`、`reputation_add_companions` 等，依需求。

### 修改

- ✏️ `rolivino/src/types/effect.ts`：加兩個 variants
- ✏️ `runtime_flow.md` 文件 companion effect 解析規則

---

## Gap 4 — Location movement model

### 決定：Map 是 browser、execute_action 攜 location_id

Model：
- Map 上點 location → UI 顯示該 location 的 actions sub-menu
- 點 action → 派出 `execute_action` intent，含 action_id + location_id
- Reducer 驗證 action_id 屬於該 location（content lint 也驗證 Location.available_action_ids 一致性）
- Reducer 把 RunState.current_location_id 設為 intent 的 location_id
- 沒有獨立 movement intent、沒有 movement cost、沒有「在某處不做事」狀態

「想在某處停留思考」？做 idle action（如 `contemplate`、`rest`、`look_around`）。Action 本身是「stay 並做某事」的具現。

### 修改

- ✏️ `runtime_flow.md` 文件此 model
- 不改 type

---

## Gap 5 — Turn lifecycle explicit

### 決定：寫 runtime_flow.md（之前 runstate.ts comment 引用但檔案不存在）

完整 lifecycle 包含：
- Pre-run setup intent processing
- Turn-start sequence
- Action execution sequence（resource clamp、modifier 套用順序、`last_action_id` 更新時機）
- Event scan timing（forced vs queued vs natural 的相對順序）
- `this_turn` modifiers expire 時機（turn-end 時清）
- `max_per_turn` counter 重設時機（turn-start 時歸零）
- Achievement evaluation 時機（after each effect + at run-end）
- end_turn intent processing
- Run-end resolution（EndingResolver、PlayerProgress 寫入、theme 切換）

### 修改

- ✏️ Write `rolivino/docs/runtime_flow.md`（NEW）

---

## Gap 6 — Intel question

### 已有決定（2026-05-01）：Intel 不是 first-class、demote 為 Item A 類

> 你帶了 Intel 卡給主角，卻是給玩家參考說你解鎖了什麼，那不是反而很出戲嗎？
> 通常是變成一個 perk（例如每週多一格時間），反而不太應該用這個來篩劇情⋯
> （Jacob, 2026-05-01）

### Reviewer 的擔憂被現有設計處理

| Reviewer 擔憂 | 現有設計如何處理 |
|---|---|
| Meta layer 需要乾淨 data boundary | Items（Category A）= 主角實體 perk、非 meta；Codex 是 meta UI 但不 gate story |
| Player knowledge 不該混入 in-world perk | 玩家知識 = 玩家腦袋；Item = 角色身上的東西。資料層只存 Item，不存「player knowledge」 |
| Cross-run progression 需要 strategic surface | `PlayerProgress.unlocked_item_library` + Codex tab；玩家 pre-run 挑 ≤3 帶入。這就是 strategic surface |

### 修改

- ✏️ 在 content_authoring.md 補一段「為什麼不是 first-class Intel」的 rationale
- ✏️ Audit 所有 docs，移除任何「Intel」字眼（理應已全部改為 Item）

---

## Gap 7 — Shop semantics

### 決定：加 Shop content type + Location.shop_id

```typescript
// rolivino/src/types/shop.ts (NEW)
export interface ShopListing {
  item_id: string;
  price: { resource_id: string; amount: number };
  /** Optional: this listing only available if condition passes (stock-out, prereq, etc.). */
  availability?: Condition;
}

export interface Shop {
  id: string;
  name: LocalizedString;
  listings: ShopListing[];
}

// rolivino/src/types/location.ts: 加 optional shop_id
shop_id?: string;
```

Engine 收 `purchase_item` intent 時：
1. 從 RunState.current_location_id 找 Location
2. Location.shop_id 找 Shop
3. Shop.listings 找 listing 對應 item_id
4. 評估 listing.availability（沒過則拒絕）
5. 扣 price.resource_id 對應 amount
6. 套 item_grant effect

### 修改

- ✏️ Add `rolivino/src/types/shop.ts`
- ✏️ `Location.shop_id` 欄位
- ✏️ `ContentLibrary` 加 shops Map
- ✏️ `runtime_flow.md` 補 purchase_item 處理規則

---

## Gap 8 — Content snapshot for replay determinism

### 決定：加 content_snapshot_hash + 拒絕 mid-run migration

```typescript
// rolivino/src/types/runstate.ts: 加欄位
content_snapshot_hash: string;  // SHA-256 of canonical content JSON at run start

// rolivino/src/types/progress.ts: RunHistoryEntry 加欄位
content_snapshot_hash: string;  // 同上、用於 replay 驗證
```

引擎在 universe 初始化時計算 hash（canonical 序列化全 ContentLibrary），run 開始時把當下 hash 存入 RunState。

**Active autosave + content_version 變更：**
- Loader 偵測 hash mismatch 時：拒絕載入、提示玩家「此存檔屬於舊版內容，必須完成或捨棄才能繼續」
- 不嘗試 mid-run migration（風險太高、定義太複雜）

**Replay test：**
- Pin content snapshot；replay 載入 RunHistoryEntry 時驗證 hash 一致
- Hash 不一致則 skip / 標記為「無法 byte-equal replay」

### 修改

- ✏️ RunState + RunHistoryEntry 加 content_snapshot_hash
- ✏️ `runtime_flow.md` 補 hash 計算與 mid-run 政策

---

## Gap 9 — Arc metadata

### 決定：Event 加 dev-time metadata（runtime 不讀）

```typescript
// event.ts
arc_id?: string;
sequence_index?: number;
tags?: string[];
```

Runtime（reducer / event scan）不讀這些；只用於：
- Content lint：「同 arc_id 的 events 應共享某些 conditions」這類規則
- Authoring 工具：把 arc 視覺化為流程圖
- LLM batching：產生同 arc 內容時保持語感一致
- Voice consistency check：傳同 arc_id 所有 events 給 LLM 做整體 review

### 修改

- ✏️ Event 加三欄位
- ✏️ content_authoring.md 加 arc 編寫慣例

---

## Gap 10 — Custom handler governance

### 決定：嚴格規則 + lint 強制

**規則：**
1. 每個 custom handler 必須註冊（`engine.registerCustomEffect / registerCustomCondition / registerCustomScoreFormula`）
2. 註冊時 universe_id 為 namespace（不同 universe 可註冊同名 handler）
3. 每個 handler 必須有：
   - 單元測試
   - 文件（purpose / args / 回傳值）
4. **Handler id 表達 mechanic、不表達 setting noun**
   - ✅ `has_any_relationship_above`（純機制）
   - ❌ `is_exam_week`（setting noun → 應寫成 phase Condition）
   - ❌ `is_in_dorm`（setting noun → 應寫成 at_location）

**Content lint 規則：**
- handler id 含 setting-specific 字串（"exam"、"club"、"university" ⋯universe 自定 banned list）→ warn
- 未註冊的 handler id → error

### 修改

- ✏️ `content_authoring.md` 加 governance section
- 之後 lint CLI 實作時補規則檢查

---

## 10 個 Questions 答案總表

| # | Question | Answer |
|---|---|---|
| 1 | Intel first-class？ | NO — Item Category A 已涵蓋 |
| 2 | Event resolution one or all？ | Forced+queued: ALL；Natural: 1 per scan（防 spam）|
| 3 | Event 需要 priority？ | NO — id 字典序 deterministic 解析 |
| 4 | Companion-targeted effects？ | 加 `_companions` 複數 variants |
| 5 | Movement intent？ | NO — execute_action 攜 location_id |
| 6 | Shops engine-level？ | YES — 加 Shop type |
| 7 | Mid-run content_version 變更？ | BLOCK — 拒絕載入 |
| 8 | reaction_rules 夠用？ | v1 夠（多 event variant + 個性 trigger）；v1.5+ 才考慮 conditional scene blocks |
| 9 | Arc metadata？ | YES（dev-time only，runtime 不讀） |
| 10 | Custom governance？ | 嚴格：註冊 + 測試 + 文件 + handler id 規則 + lint |

---

## 修改清單（執行順序）

### Phase A — Type 補齊（before 進 C）

1. `src/types/effect.ts` — 加 `relationship_add_companions` / `relationship_set_companions`
2. `src/types/event.ts` — 加 `arc_id` / `sequence_index` / `tags`
3. `src/types/shop.ts` — NEW
4. `src/types/location.ts` — 加 `shop_id?`
5. `src/types/content.ts` — `ContentLibrary` 加 shops Map
6. `src/types/runstate.ts` — 加 `content_snapshot_hash`
7. `src/types/progress.ts` — `RunHistoryEntry` 加 `content_snapshot_hash`

### Phase B — Doc 補齊（before 進 C）

8. `docs/runtime_flow.md` — NEW（canonical lifecycle spec）
9. `docs/engine_design.md` — REWRITE 對齊當前 types
10. `docs/content_authoring.md`：
    - 加「為什麼 Intel 不是 first-class」rationale
    - 加 arc 編寫慣例
    - 加 custom handler governance section

### Phase C — Audit recursive_college docs

11. 搜尋並修正任何殘留 "Intel" 字眼（理應已改為 Item，但確認）

---

## Verdict

Reviewer 的 review **直擊重點**——大多數 gap 是「runtime 語意應顯式化但目前 implicit」。修完 Phase A+B+C 後架構鎖定，contract drift 風險降到最低，可放心進 reducer 實作。

特別感謝 reviewer 點出：
- **Companion-relative effect 缺口**（這是 vertical slice 內容會直接撞上的問題）
- **Content snapshot hash**（replay 確定性的最後一塊 puzzle）
- **Custom handler governance**（防止 setting noun 滲透引擎）

唯一 reviewer 與 Jacob 既有決定衝突的點是 **Intel first-class question**——本回應 doc 已說明為何維持現有決定（玩家知識 = 玩家腦袋；Item 已涵蓋 in-world perk surface）。

---

**結論：** 進入修改 Phase A+B+C，再進 C。

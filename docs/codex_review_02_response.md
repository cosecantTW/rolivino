# Codex Review 02 — Response & Conclusions

回應 `codex_review_02.md`（2026-05-06，Phase A/B 之後的 recheck）。本文件記錄每個 issue 的決定 + 修改清單，並回應 Jacob 提出的「agent 模式擴充」設計問題。

---

## TL;DR

**10 個 issue 全部接受、有清晰 fix 路徑：**
- 5 個 type 補強
- 3 個 lint 規則
- 1 個 simplification（forced scan abandon-on-pause）
- 1 個 命名 convention

**Agent 模式問題：架構支援、需要 4 個小擴充、v1 預留 hook、v1.5 落地。**

修完後**架構 100% 鎖定**，可進 reducer 實作。

---

## 10 Issues

### Issue 1 — Reducer error result

**FIX：加 typed error result。**

```typescript
// src/types/intent.ts
export type EngineError =
  | { code: 'invalid_intent'; reason: string }
  | { code: 'invalid_state_transition'; reason: string }
  | { code: 'condition_failed'; condition_path: string }
  | { code: 'resource_insufficient'; resource_id: string; required: number; have: number }
  | { code: 'content_not_found'; ref_type: string; id: string }
  | { code: 'content_validation_failed'; details: unknown }
  | { code: 'content_snapshot_mismatch'; expected: string; got: string };

export type ReducerResult =
  | { ok: true; session: SessionState; progress: PlayerProgress }
  | { ok: false; error: EngineError; session: SessionState; progress: PlayerProgress };

export type Reducer = (
  session: SessionState,
  intent: Intent,
  ctx: ReducerContext
) => ReducerResult;
```

State 在 error 時不變，但仍回傳（方便 UI 不需重抓）。

### Issue 2 — RNG seed provenance

**FIX：加 initial_rng_seed。**

```typescript
// runstate.ts
initial_rng_seed: number;       // 設定一次、不變
rng_state: number;               // 每次 roll 推進

// progress.ts (RunHistoryEntry)
initial_rng_seed: number;
```

Replay 從 initial_rng_seed 重設、跑 intent_log，rng_state 自動還原。

### Issue 3 — Forced scan resumability

**DECIDE：簡化為 abandon-on-pause。**

當 forced event 觸發 choice 暫停 ongoing_event 時：
- 該 turn-start 的 forced scan 立刻 abandon（剩餘 candidate 不 fire）
- Choice resolve 後進入 after-action 流程（drain queue + ≤1 natural scan）
- 該 turn 的剩餘 forced events 等下個 turn-start 才會被 fire

**取捨：** 同 turn 兩件儀式擠在一起 = bad UX。Abandon 把它們自然分開。作者真的需要強制兩件 forced 同 turn fire 必須合併成單一 event 或用 `branch_to_event_id` 串。

### Issue 4 — Companion effect context

**FIX：加 `current_action_companion_ids` 到 RunState。**

```typescript
// runstate.ts
current_action_companion_ids?: string[];
```

設定/清除時機：
- `execute_action` Intent 處理時 set 為 intent.companion_character_ids
- `turn-start sequence` 清除（下個 turn 重新計算）
- `_companions` effects 讀此欄位

**Lint 規則（content_authoring.md 補）：**
- `relationship_*_companions` 不能用在 turn-start forced events（沒 companion context）
- `relationship_*_companions` 用在 queued events 時：companion 是該 queue 進去時的 action 的 companions（透過 `RunState.current_action_companion_ids` snapshot 在 queue_event 觸發時）

### Issue 5 — `time_slots` 從 runtime_flow 移除

**FIX：移除引擎自動 turn-end 檢查；玩家總是要主動 `end_turn`。**

runtime_flow.md 對應段改為：

> 玩家在 player view 自由 execute_action，**只要資源 + max_per_turn 允許就能繼續**。引擎不會自動結束 turn。  
> UI 可依資源狀態提示玩家「結束本回合」（純 UI 行為），但 `end_turn` Intent 必須由玩家主動 派出。

引擎不知道哪個資源是「primary turn resource」。Universe 內容會自然限制（actions 都吃 time_slots → 沒 time_slots 就沒 actions 可選 → 玩家自然按 end_turn）。

### Issue 6 — `item_in_loadout` lint 規則

**FIX：補 lint 規則 + 文件。**

| Condition 用在 | `item_in_loadout` 是否允許 |
|---|---|
| `Event.trigger` | ✅ 允許，但 lint 需在同 arc_id 找到 alternative event 覆蓋 no-loadout 情境 |
| `Choice.requires` | ✅ 允許，但 lint 需在同 event 內有非 loadout-gated alternative choice |
| `Action.availability` | ❌ 禁止（actions 是玩家主動，loadout-gating active = 作業感） |
| `Achievement.unlock_conditions` | ❌ 禁止（achievement 應該靠 in-run 努力，不是帶東西進來） |
| `Ending.trigger` | ❌ 禁止（同上邏輯） |
| `Location.discoverability` | ❌ 禁止（location-gating active = 作業感） |

`item_in_inventory`（Category B/C）任意 context 都允許（in-run 取得，無作業感問題）。

### Issue 7 — Passive item derived semantics

**FIX：加 `PassiveEffect` 子型別 + 引擎 derive。**

```typescript
// item.ts
export type PassiveEffect =
  | { kind: 'resource_max_modifier'; resource_id: string; delta: number }
  | { kind: 'resource_per_turn_modifier'; resource_id: string; delta: number };

export type ItemActivation =
  | { kind: 'loadout'; effects: Effect[] }
  | { kind: 'passive'; effects: PassiveEffect[]; activation_conditions?: Condition }
  | { kind: 'consumable'; effects: Effect[] };
```

引擎計算 effective resource 時：
```
effective_max(r) = base_max(r) 
                 + Σ resource_modifiers[r].max
                 + Σ passive_items[r].max  (where item ∈ in_run_inventory ∧ activation_conditions pass)
```

Reducer 不 apply passive item effects；查詢時 derive。**避免 modifier 重複堆疊。**

### Issue 8 — Mid-run content mismatch UX

**DECIDE：v1 = 拒絕載入、玩家須 abandon。**

runtime_flow.md 對應段改為：

> Loader 偵測 `RunState.content_snapshot_hash !== hash(currentContent)`：
> - **拒絕載入**該 SessionState
> - UI 顯示：「此存檔屬於舊版本內容，無法繼續。」
> - 提供唯一選項：「結束此 run（保留已解鎖成就 / item / endings）」
> - 玩家確認後 → SessionState 清除、PlayerProgress 保留 → 主選單
> 
> v1.5+ 可加「retain old content snapshot 讓 run 跑完」當作補救路徑、不在 v1 範圍。

### Issue 9 — Shop lifecycle rules

**DECIDE：v1 規則。**

```
1. Shops 只賣 passive + consumable items（loadout 進不了 listings）
2. Loadout library 解鎖只透過 achievement.rewards 的 unlock_item effect
3. 同一 unique passive item 已在 inventory 時嘗試購買 → ReducerResult.error 'invalid_intent'
   reason: 'already_have_unique_item'
4. Consumable 購買累加 in_run_inventory 的 quantity
5. ShopListing.price 覆蓋 Item.default_price；無 ShopListing.price 時用 default_price；
   兩者皆無 → content lint error
```

寫進 content_authoring.md。

### Issue 10 — Event id ordering convention

**ADD CONVENTION（content_authoring.md）：**

```
ev_000_<global>     全局 ritual events（orientation / midterm / finals / anniversary）
ev_100_<arc>_<n>    Arc / route events（如 ev_100_chen_01_meet）
ev_500_<location>   Location-bound natural events
ev_900_random_*     Random / filler events
ev_999_<true_end>   True-end gate events
```

字典序 = forced scan 順序、natural scan 順序。設計者改 id 影響 runtime ⇒ 改 id 是 breaking change。Lint：
- ID 不符前綴 → warn
- 同前綴 + 同 arc + 缺 sequence_index → warn

---

## Agent 模式設計回應

### 簡短答案

**架構支援、需要 4 個小擴充、v1 預留 hook、v1.5 落地。**

### 需要的 4 個擴充

#### 1. `inject_content` Intent

```typescript
| { kind: 'inject_content';
    events?: Event[];
    characters?: Character[];
    locations?: Location[];
    items?: Item[];
    achievements?: Achievement[];
    endings?: Ending[];
  }
```

Reducer 收到後 merge 進「**dynamic content layer**」（與 base ContentLibrary 並存的 read-only overlay）。Replay 從 intent_log 還原 — 因為 inject 內容已記錄在 log。

ContentLibrary 邏輯重新定義：
- `base`：universe init 時 loaded 的靜態內容（hash 進 content_snapshot_hash）
- `dynamic`：透過 inject_content 累積（不進 base hash）
- `merged view`：reducer 看到的合併視圖（id 衝突時 dynamic 覆寫 base）

#### 2. `Universe.turn.end_condition?: Condition`

```typescript
turn: {
  unit_label: LocalizedString;
  total_turns: number;             // hard cap，safety net
  end_condition?: Condition;       // 提早 run-end 的條件
  default_phase: ...;
  phase_markers: ...;
}
```

引擎在每個 `end_turn` 後評估：
```
if end_condition && evaluate(end_condition, state, progress):
  → run-end
elif current_turn === total_turns:
  → run-end
else:
  → 進入 turn N+1
```

Agent universe 可設：
- `total_turns: 9999`（實質無限上限）
- `end_condition: { type: 'achievement_unlocked', achievement_id: 'ach_great_finale' }`
- 或 `{ type: 'and', conditions: [relationship..., flag_set..., ...] }`

#### 3. LLM Integration Layer（外部、非 reducer）

```
[Player Intent] → Reducer → newSession
                              ↓
                    [Agent observer]  ← 觀察 newSession，決定何時 invoke LLM
                              ↓
                       [LLM API call]
                              ↓
                  [inject_content Intent] → Reducer → newSession'
                              ↓
                       [continue loop]
```

Agent observer 是引擎之外的 orchestration module。它：
- 訂閱 reducer 的 newSession output
- 依規則判斷該 invoke LLM 的時機（如：「有 free natural scan 且玩家未見過此情境」）
- 構造 prompt（含當前 RunState snapshot + 設定 anchor）
- 收 LLM 回應 → Zod 驗證 → 包成 inject_content Intent → 餵 reducer

引擎仍是 pure function；LLM 不確定性被 inject_content 的內容**寫進 intent_log 凍結確定性**。

#### 4. Inject-time validation

LLM 產的 JSON 進 inject_content 前必須：
- Zod schema 驗證
- ID 唯一性檢查（不能撞 base ContentLibrary）
- 引用 ID 解析（如 event 引用了不存在的 character）
- Custom handler governance 檢查（lint 規則）

驗證失敗 → ReducerResult.error → orchestration layer 重試或人工介入。

### v1 預留 Hooks

不實作 agent 模式，但保留可擴充的點：

1. ✅ Intent discriminated union（容易加新 kind）
2. ✅ ReducerResult typed error（本次 review 已決定加）
3. ✅ Universe.turn 結構（將加 end_condition 欄位 — 即使 v1 不用，預留 schema 不破壞）
4. ✅ ContentLibrary 是 plain object（可 wrap 為 layered）

### v1.5+ 才實作的部分

- inject_content Intent 落地
- Layered ContentLibrary 實作
- Agent orchestration module
- LLM provider abstraction（同已存在的 dev-time `runLLM` API）
- Streaming UI 對 agent-generated content 的渲染

### Risk & Mitigation

| Risk | Mitigation |
|---|---|
| LLM 產 invalid content | Zod + ID resolution + reducer error result |
| LLM 產 setting noun 進引擎 | Custom handler governance lint runtime |
| 內容失控過量 | Universe.dynamic_quota（每 turn 上限）|
| Replay log 爆量 | Compress；對遠歷史 archive |
| 確定性破壞（同 prompt 不同回應）| Provider deterministic mode（temp=0、seed）+ 內容凍結進 intent_log |

### 哲學含意

ADR-003「dev-time only LLM」**仍然成立**——agent 模式是 opt-in 的擴充，不是 default 行為。

Universe 可以選擇：
- **Static universe**（如 Recursive College）：dev-time AI 產內容、runtime 無 LLM
- **Agent universe**（v1.5+ 新類型）：runtime 動態 inject_content + LLM observer

兩者共用同一個 reducer 引擎；玩家只看到不同 universe 的不同內容生成模式。

---

## 修改清單（Phase D，本次 review 結果）

### 型別補強

1. `intent.ts`：加 `EngineError` + `ReducerResult` + 更新 `Reducer` 簽名
2. `runstate.ts`：加 `initial_rng_seed` + `current_action_companion_ids?`
3. `progress.ts`：`RunHistoryEntry` 加 `initial_rng_seed`
4. `item.ts`：加 `PassiveEffect` 子型別 + 收緊 passive activation
5. `universe.ts`：加 `Universe.turn.end_condition?: Condition`（agent hook）

### 文件補強

6. `runtime_flow.md`：
   - Forced scan abandon-on-pause 規則
   - 移除自動 turn-end 檢查（time_slots 段）
   - Mid-run content mismatch UX 精修
   - Companion context lifecycle
   - Passive item derive semantics
7. `content_authoring.md`：
   - `item_in_loadout` lint 規則
   - Shop lifecycle rules
   - Event id naming convention
   - Companion effects 用法限制
8. `engine_design.md`：補 ReducerResult 簽名

### 預留 hooks（agent 模式）

9. `Universe.turn.end_condition` 欄位（v1 不必填、v1.5 啟用）
10. ContentLibrary 設計文件補「base + dynamic」雙層結構（implementation defer 到 v1.5）

---

## Verdict

Reviewer 02 的 10 個 issue 全部接受。修完後架構 100% 鎖定。

對於 agent 模式 — 我給的答案是「**架構已經為它準備好**」。原因是早期決定（pure-function reducer + Intent log + ContentLibrary 是值不是 reference）剛好就是 agent 模式需要的基礎。剩下只是 4 個小擴充，v1 預留 hook、v1.5 落地。

**結論：** 進入修改、修完進 C（reducer 實作）。

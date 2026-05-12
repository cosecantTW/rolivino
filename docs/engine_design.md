# rolivino — 引擎技術架構

> **Canonical contract**：本文件描述當前架構。實作行為由 `src/types/*.ts`（型別合約）+ `docs/runtime_flow.md`（runtime 行為合約）共同定義。  
> 內容創作慣例見 `docs/content_authoring.md`。

---

## 設計目標

建立一個**敘事 Roguelike 引擎**：

1. **抽換 Universe**：完全不同題材、節奏、規模的作品共用同一份引擎程式碼
2. **增量擴充**：同 universe 內事後追加角色 / 劇情 / 場景，不需動既有檔案
3. **內容與邏輯分離**：所有內容以結構化資料儲存，引擎只負責讀取與運行
4. **Pure-function reducer + 完全確定性 replay**：deterministic、test-friendly

> **核心設計原則：** 引擎程式碼裡**絕對不能出現**特定設定詞彙（「週」「大學」「社團」「魔法」等）。這些都應該是資料層的一部分。

---

## 五層架構

```
┌─────────────────────────────────────┐
│  Mechanics（程式碼）                  │  Reducer + Resolvers
├─────────────────────────────────────┤
│  Meta（玩家進度，跨 run 持久）         │  PlayerProgress
├─────────────────────────────────────┤
│  State（單輪狀態）                    │  RunState
├─────────────────────────────────────┤
│  Content（角色、地點、事件、道具⋯）   │  ContentLibrary
├─────────────────────────────────────┤
│  Universe（設定根：規則集）            │  Universe
└─────────────────────────────────────┘
```

每層只依賴下層。Universe 抽換 = 做新作品。Content 增量擴充 = JSON 檔加減、引擎不動。

---

## Layer 1: Universe

定義一個世界的規則。`src/types/universe.ts`。

| 欄位 | 用途 |
|---|---|
| `id`, `name`, `description` | 世界識別與簡介 |
| `schema_version`, `content_version` | save migration 用 |
| `turn` | 回合單位（unit_label）、總回合（total_turns）、phase markers + default_phase |
| `personality_dimensions[]` | 個性軸（typically 4-6） |
| `skill_types[]` | 技能維度（per-run 累積，跨 run 重置） |
| `reputation_circles[]` | 名聲圈子 |
| `resource_types[]` | 資源（time / stamina / money 等） |
| `constants` | 個性 resistance（asymmetric blend 公式參數） |
| `pre_run_setup_steps[]` | Pre-run UI 流程（含 select_protagonist / discrete_choice / select_items / departure_confirmation） |
| `starting_location_id` | 每 run 玩家起始地點 |
| `descriptors` | 數值 → 玩家可見文字（skill / relationship / reputation 三類） |
| `themes` | trajectory_id → CSS token palette（含必填 `default`） |

**設計含意：** Universe 抽換 = 換 universe.json 的這些欄位。第二作（科幻 / 職場 / 奇幻）只需重新填、不動引擎程式碼。

---

## Layer 2: Content

7 個內容類型，每個是 ContentLibrary 內的一個 Map。所有內容 **read-only**。

### `Character`（含 Protagonist 角色）
單一型別、`is_protagonist?: boolean` 區分。含 base_personality、affiliated_circles、portraits、availability、reaction_rules，以及 protagonist-only 的 starting_* 欄位。`src/types/character.ts`。

### `Location`
玩家可走訪的地點。每個 location 有 background_image（in-run 全屏背景）、可選的 discoverability Condition、available_action_ids、optional shop_id，以及 `connections[]`——outbound 連結，每筆指定目標 location id + button_position（0..1 normalized 座標，標示在這個 location 背景中可點的出口熱點）。地點之間沒列在 connections 的不能走過去。`src/types/location.ts`。

### `Action`
玩家可執行的活動。availability、resource_costs、effects、prompts_companion、max_per_turn。`src/types/action.ts`。

### `Event`
劇情單位。trigger Condition、forced/probability/once_per_run/once_per_save/max_occurrences_per_run、scenes、choices、outcomes、arc_id/sequence_index/tags（dev-time）。`src/types/event.ts`。

### `Item`
道具，三類 activation：
- `loadout`：pre-run 帶入、整 run 持續、**禁止 gate 劇情**
- `passive`：in-run 持有、可有 activation_conditions、**可 gate 劇情**
- `consumable`：use_item 觸發單次、**可 gate 劇情**

`src/types/item.ts`。

### `Achievement`
成就。unlock_conditions Condition、rewards Effect[]、hint_when_locked。連續 evaluate（每 effect 套用後 + run-end）。`src/types/achievement.ts`。

### `Ending`
結局。trigger Condition + priority + optional score_formula + trajectory_id + reveal_scenes + rewards。`src/types/ending.ts`。

### `Shop`
商店。listings（item_id + price + 可選 availability）。Location 引用 shop_id。`src/types/shop.ts`。

---

## Layer 3: State (RunState)

單一 run 的 mutable 狀態。**Reset between runs**（跨 run 不延續）。`src/types/runstate.ts`。

主要欄位：
- `universe_id` / `content_version` / `content_snapshot_hash` — 識別 + 確定性
- `active_protagonist_id`、`current_turn`、`current_location_id`、`last_action_id`
- `personality_vector`（cached，asymmetric blend 累積）
- `skills` / `relationships` / `reputations`（per-run 累積）
- `resources` + `resource_modifiers[]` 堆疊
- `flags`
- `loadout_item_ids` + `in_run_inventory[]`
- `event_log[]` + `event_occurrence_counts` + `pending_event_queue[]`
- `achieved_in_run[]` + `deferred_notifications[]`
- `action_log[]`
- `rng_state`（Mulberry32 32-bit）
- `ongoing_event?: { event_id }`（事件等選擇時 set）

---

## Layer 4: Meta (PlayerProgress)

跨 run 永續。獨立持久層（不在 SessionState autosave）。`src/types/progress.ts`。

主要欄位：
- `unlocked_achievements`、`unlocked_item_library`、`unlocked_endings`
- `tried_protagonist_ids`
- `run_history[]`（含 intent_log、content_snapshot_hash、final_personality、final_skills 等）
- `universe_completion[]`（每 universe 的計數統計）
- `locked_theme_id?`（Settings 鎖定 theme）
- `schema_version`

---

## Layer 5: Mechanics

Pure-function reducer + resolvers。`src/types/intent.ts` 含 reducer 簽名；`docs/runtime_flow.md` 含完整 lifecycle。

### Reducer 簽名

```typescript
type Reducer = (
  session: SessionState,
  intent: Intent,
  ctx: { universe: Universe; content: ContentLibrary; progress: PlayerProgress }
) => { session: SessionState; progress: PlayerProgress };
```

### SessionState

```typescript
type SessionState =
  | { kind: 'main_menu' }
  | { kind: 'pre_run'; selections: PreRunSelections; intent_log: Intent[] }
  | { kind: 'in_run'; run: RunState; intent_log: Intent[] }
  | { kind: 'run_ended'; run: RunState; ending_id: string; intent_log: Intent[] };
```

### Intent 種類（10 個）

Pre-run：`select_protagonist` / `select_discrete_option` / `select_items` / `confirm_departure`  
In-run：`execute_action` / `select_choice` / `end_turn` / `purchase_item` / `use_item`  
Termination：`abandon_run`

### Resolvers（mechanics 子模組）

| Resolver | 職責 |
|---|---|
| `ConditionEvaluator` | 評估 Condition predicate |
| `EffectApplier` | 套用 Effect 到 RunState（recursive fold） |
| `EventTriggerResolver` | 掃描可觸發 events（forced / natural / queued） |
| `PersonalityResolver` | 套用 personality_impact（asymmetric resistance 公式） |
| `ThemeResolver` | 計算下 run theme（依 ending.trajectory_id） |
| `EndingResolver` | run-end 結算（priority tier + score_formula tie-break） |
| `RngResolver` | Mulberry32 advance |
| `ContentHasher` | SHA-256 of canonical content（snapshot 用） |

---

## 確定性 Replay

```
給定:
  initial_progress: PlayerProgress
  universe: Universe
  content: ContentLibrary（特定 content_snapshot_hash）
  intent_log: Intent[]

可重現:
  final_session: SessionState
  final_progress: PlayerProgress
  byte-equal
```

- RNG state 是 RunState 一部分，每次 random 推進確定性
- `content_snapshot_hash` 鎖內容版本；replay 跨內容版本會失敗（明確標記、不嘗試適配）

---

## 設計原則

### Pure-function 強制
- 所有 reducer / resolver / evaluator / applier 是純函式
- No mutation；每次回傳新 state
- No side effect；no I/O；no Date.now()（時間用 Intent payload 顯式傳）

### 個性原則（active vs passive）
- Personality **不該** gate active 玩家選擇（Choice.requires / Action.availability）
- Personality **可以**用於 passive 反應（Event.trigger / reaction_rules / Achievement / Ending）
- 詳見 content_authoring.md

### Item gating 原則
- Loadout（A）絕不 gate 劇情
- Passive（B）/ Consumable（C）可 gate（in-run 取得 = 進展感不是作業感）
- 詳見 content_authoring.md

### Roguelike 純度
- No rewind / no save-scum / single-slot autosave-resume
- Personality vector 不展示（year-end ceremony 才 reveal）
- Skills/relationships/reputations 用敘述 descriptor 展示（不顯示數字）

### 引擎擴充點
- `Condition.custom` / `Effect.custom` / `ScoreFormula.custom`：custom predicate / effect / score handler
- 每個 handler 須 namespace by universe id + 註冊 + 測試 + 文件
- handler id 表達 mechanic、不表達 setting noun（content lint 強制）

---

## 相關文件

- [`runtime_flow.md`](./runtime_flow.md) — Reducer lifecycle 完整合約
- [`content_authoring.md`](./content_authoring.md) — 內容寫作慣例與設計準則
- [`project_overview.md`](./project_overview.md) — 高層介紹
- [`adr/`](./adr/) — Architecture Decision Records
- [`TODOS.md`](./TODOS.md) — Roadmap

---

## Agent Mode Extensions (v1.5+)

引擎為「agent 模式 universe」預留擴充能力，但 v1 不實作。

### 何謂 agent 模式

- LLM 在 runtime 動態產生新 character / event / location 等內容、串進玩家 run
- Run 不固定回合數；end_condition 條件達成才結束
- 適合 emergent narrative / 模擬類 universe（社交派對 / 太空殖民地 / 漂流冒險⋯）

### 已在 v1 schema 預留的 hooks

- ✅ `Universe.turn.end_condition?: Condition` — 變長 run 條件（v1 不必填）
- ✅ Pure-function reducer + Intent log — agent 產出包成 Intent 進 log，replay 自動確定性
- ✅ ContentLibrary 是 plain object — 可 wrap 為 base+dynamic 雙層
- ✅ ReducerResult typed error — agent 產出無效時清楚回報

### v1.5+ 才實作的部分

#### 1. `inject_content` Intent

```typescript
| { kind: 'inject_content';
    events?: Event[]; characters?: Character[];
    locations?: Location[]; items?: Item[];
    achievements?: Achievement[]; endings?: Ending[];
  }
```

Reducer 收到後 merge 進 dynamic content layer（與 base ContentLibrary 並存的 read-only overlay）。Replay 從 intent_log 還原。

#### 2. Layered ContentLibrary

```
base    : universe init 時 load 的靜態內容（hash 進 content_snapshot_hash）
dynamic : 透過 inject_content 累積（不進 base hash）
merged  : reducer 看到的合併視圖（id 衝突時 dynamic 覆寫 base）
```

#### 3. LLM Integration Layer（**外部，非 reducer**）

```
Player Intent → Reducer → newSession
                              ↓
                    Agent observer（外部 module）
                              ↓
                       LLM API call
                              ↓
                  Zod validation + ID resolution
                              ↓
                  inject_content Intent → Reducer → newSession'
```

引擎不知道有 LLM；只看 Intent 進來、apply 完事。Pure function 性質保留。

#### 4. Inject-time validation

LLM 產 JSON 進 inject_content 前必須：
- Zod schema 驗證
- ID 唯一性檢查（不能撞 base ContentLibrary）
- 引用 ID 解析
- Custom handler governance lint

驗證失敗 → ReducerResult.error → orchestration layer 重試或人工介入。

### Determinism 保留

LLM 不確定性被 inject_content 內容**寫進 intent_log 凍結**。Replay 重跑 intent_log 即可重現該 run（完整 LLM-generated content 在 log 裡）。

唯一前提：原始 LLM call 用 deterministic mode（temp=0 + 固定 seed），且 provider response 在 log 寫入時間 stable（極小機率變動）。

### 哲學含意

ADR-003（dev-time only LLM）**仍然成立**——agent 模式是 opt-in 的擴充、不是 default。

Universe 可以選擇：
- **Static universe**（Recursive College、第二作）：dev-time AI 產內容、runtime 無 LLM
- **Agent universe**（v1.5+ 新類型）：runtime 動態 inject_content + LLM observer

兩者共用同一個 reducer 引擎；玩家只看到不同 universe 的不同內容生成模式。

---

## 開發優先順序

採「作品優先、引擎為副產品」：

1. **types.ts**（已完成）— 所有 type 合約
2. **runtime_flow.md**（已完成）— lifecycle 合約
3. **Vertical slice 內容**（recursive_college repo） — 2 主角、2 NPC、5 location、6-8 action、~15-20 events、5+1 endings
4. **Reducer 實作 + Zod schemas + content lint CLI**
5. **Test framework**（vitest，path A-D scenarios + replay determinism）
6. **CLI mode**（terminal 試玩）
7. **Web UI**（v1 ship target）
8. **第二作 universe**（真正驗證引擎泛化）

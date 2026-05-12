# rolivino — Runtime Flow

引擎 reducer 的 canonical lifecycle 合約。**不依此規則的實作 = bug**。

---

## SessionState 狀態機

```
┌─────────────────────────────────────────────────────────────────────┐
│  main_menu                                                          │
│   ├─ engine.startNewRun() ──────────────────────────────────┐       │
│   │                                                         ▼       │
│   │                                                    ┌─────────┐  │
│   │                                                    │ pre_run │  │
│   │                                                    └────┬────┘  │
│   │                                                         │       │
│   │                              confirm_departure intent   │       │
│   │                                                         ▼       │
│   │                                                    ┌─────────┐  │
│   │                                                    │ in_run  │  │
│   │                                                    └────┬────┘  │
│   │                                                         │       │
│   │  ┌──────────────────────────────────────────────────────┤       │
│   │  │ end_turn at last turn → run_ended                    │       │
│   │  │ abandon_run → main_menu (PlayerProgress unlocks 保留) │       │
│   │  ▼                                                      │       │
│   │  ┌──────────┐                                           │       │
│   │  │run_ended │── engine.toMainMenu() ────────────────────┘       │
│   │  └──────────┘                                                   │
│   ◀─────────────────────────────────────────────────────────────────┘
└─────────────────────────────────────────────────────────────────────┘
```

`engine.startNewRun()` / `engine.toMainMenu()` 是 engine API、**不**是 Intent（不進 intent_log）。

`abandon_run` / `confirm_departure` / `end_turn` 是 Intent。

---

## Pre-run setup

引擎按 `universe.pre_run_setup_steps[]` 順序展示步驟。每個步驟對應一個 Intent：

| Step kind | 匹配 Intent | 寫入 selections |
|---|---|---|
| `select_protagonist` | `select_protagonist` | `protagonist_id` |
| `discrete_choice` | `select_discrete_option` | `discrete_choices[step_id] = option_id` |
| `select_items` | `select_items` | `item_ids[]` |
| `departure_confirmation` | `confirm_departure` | （觸發 transition） |

`select_items` Intent 在 pre-run 階段已驗證：
- 每個 item id 存在於 `content.items`
- `item.activation.kind === 'loadout'`（非 loadout item 不可帶上 run）
- 每個 id 必須在 `PlayerProgress.unlocked_item_library`
- 數量 ≤ 對應 `select_items` step 的 `max_slots`
- 無重複 id

收到 `confirm_departure` 時，reducer 檢查必要 selections 是否齊全：
- `protagonist_id` 缺 + 無 default protagonist → **error**
- 任何 discrete_choice 缺選 + 無 default option → **error**
- `item_ids` 缺（即使全 0 也算「選了 0 個」）→ 用空陣列

通過後構築 initial RunState（見下節）。

---

## Initial RunState 構築（confirm_departure 處理）

收到 confirm_departure 時，reducer 執行：

```
1. 計算 content_snapshot_hash = SHA-256(canonical({ universe, content }))
2. 取出 protagonist = content.characters.get(selections.protagonist_id)
3. RunState 初始化：
   universe_id, content_version, content_snapshot_hash 從 universe + content
   active_protagonist_id = selections.protagonist_id
   current_turn = 1
   current_location_id = universe.starting_location_id

   personality_vector[axis] = universe.PD[axis].initial_value 
                             + (protagonist.starting_personality_bias[axis] ?? 0)
   
   skills[skill] = universe.ST[skill].initial_value 
                  + (protagonist.starting_skills[skill] ?? 0)
   
   relationships = { ...protagonist.starting_relationships }
   reputations = { ...protagonist.starting_reputations }
   
   resources[resource] = universe.RT[resource].max ?? universe.RT[resource].per_turn_amount
   resource_modifiers = []
   
   flags = {}
   loadout_item_ids = selections.item_ids
   in_run_inventory = []
   event_log = []
   event_occurrence_counts = {}
   pending_event_queue = []
   achieved_in_run = []
   deferred_notifications = []
   action_log = []
   rng_state = (從 system entropy seed)
   ongoing_event = undefined
   last_action_id = undefined

4. 套用 discrete_choice options 的 PreRunEffect 列：
   for each step_id, option_id in selections.discrete_choices:
     option = step.options.find(o => o.id === option_id)
     for each effect in option.effects:
       apply (per PreRunEffect 語意，見下節)

5. 套用 loadout items（kind = 'loadout'）：
   for each item_id in loadout_item_ids:
     item = content.items.get(item_id)
     if item.activation.kind === 'loadout':
       apply item.activation.effects

6. 同 Turn-start sequence steps 4-7（含 forced events 等）
7. session.kind = 'in_run'
```

> **注意：** `Universe` 應加 `starting_location_id: string` 欄位（之前未明確）。Phase A 修改清單已含。

---

## PreRunEffect 套用語意

PreRunEffect 是 Effect 的子集，限制為 mutation 不依賴 in-run state 的種類：

| PreRunEffect kind | 套用 |
|---|---|
| `resource_per_turn_modifier` | 加入 resource_modifiers，duration 隱含 'this_run' |
| `resource_starting_modifier` | resources[resource] += delta（clamp） |
| `skill_starting_modifier` | skills[skill] += delta（clamp） |
| `reputation_starting_modifier` | reputations[circle] += delta |
| `set_flag` | flags[flag] = true |

---

## Turn-start sequence

每個新 turn 開始時呼叫（含 turn 1）：

```
1. (Turn > 1) Increment current_turn
2. Reset turn-scoped state:
   - last_action_id = undefined
   - current_action_companion_ids = undefined
   - current_location_id = universe.starting_location_id（新的一天從安全/起始地點開始）
   - per-action max_per_turn 計數器歸零
   - 移除所有 expires_at_turn_end < current_turn 的 resource_modifiers
3. Refresh resources（每個 ResourceType）：
   effective_per_turn = base_per_turn + sum(active modifiers, kind='per_turn')
   effective_max = base_max + sum(active modifiers, kind='max')
   resources[r] = clamp(resources[r] + effective_per_turn, 0, effective_max)
4. Phase 計算：
   current_phase_id = lookup(current_turn, universe.turn.phase_markers)
                     ?? universe.turn.default_phase.id
5. Drain pending_event_queue（FIFO，每個 event 無條件 fire）
6. Forced events scan（**abandon-on-pause** 規則）：
   candidates = events filter forced=true AND trigger pass 
                AND not (once_per_run AND already fired)
                AND not (event_occurrence_counts[id] >= max_occurrences)
   sort by event id 字典序
   for each event in order:
     fire it（state 套用後再 fire 下一個）
     同一次 forced scan 中，每個 event id 最多 fire 一次；若 trigger 仍維持 true，
     也不會在同一輪 scan 內重複套用 outcomes
     IF event 含 choices:
       set ongoing_event = { event_id }
       **abandon 整個 forced scan**（剩餘 candidates 不 fire）
       RETURN（等下個 select_choice intent）
   注：abandon 後玩家 resolve choice → 進入 after-action 流程（drain queue + ≤1 natural scan），
   不再回原 forced scan。剩餘 forced events 等下個 turn-start 才會被 fire。
7. Natural events scan（turn-start 變體）：
   candidates = events filter forced=false AND trigger pass + RNG roll < probability ...
   sort by event id 字典序
   fire **at most 1** event
   若 fire 的 event 含 choices：set ongoing_event, RETURN
```

---

## Movement (`move_to_location` Intent)

```
1. Validate intent:
   - run.ongoing_event 必須為 undefined（dialog 期間禁止移動）
   - target = content.locations.get(intent.location_id) 必須存在
   - target.discoverability 必須通過
   - from = content.locations.get(run.current_location_id)
   - 若 from.connections 已定義（包含空陣列），intent.location_id 必須在其中；
     未定義（agent 模式 / 過渡內容）視為開放，允許任意移動
2. Apply: run.current_location_id = intent.location_id
3. 不消耗資源、不推進回合、不觸發 forced/natural scan
   （行動本身在後續 execute_action 才觸發這些）
```

需要把「移動 + 行動」合成一次消耗（如「步行回家路上聽到八卦」）時，作法是在 action.effects 自身包含對 location_id 的轉移效果，或者讓 action 的 effect_hint 點明它隱含的移動。引擎只保留 move_to_location 為純粹的位置切換。

---

## After-action sequence (`execute_action` Intent)

```
1. Validate intent:
   - action = content.actions.get(intent.action_id), 存在?
   - location = content.locations.get(intent.location_id), 存在?
   - intent.action_id IN location.available_action_ids?
   - location.discoverability passes?（hidden/locked location 不可從 intent 執行）
   - action.availability passes?
   - resource_costs satisfiable? (current >= cost for each)
   - max_per_turn 未超過?
   - companion_character_ids 驗證（若 intent 帶 ids）：
     * action.prompts_companion 必須為 true
     * ids 不得重複、不得等於 active_protagonist_id
     * 每個 id 必須存在於 content.characters
     * 每個 character.availability 必須通過
   - 失敗 → 不變更 state，回傳 error

2. Apply action:
   - current_location_id = intent.location_id
   - last_action_id = intent.action_id
   - **current_action_companion_ids = intent.companion_character_ids ?? []**
   - 增加 action 此 turn 的計數
   - action_log.push({ turn, location_id, action_id, companion_character_ids })
   - Apply resource_costs（每個 resource_id 扣對應 amount，clamp 0）
   - Apply action.effects 依陣列順序（reducer fold）
     - `_companions` effects 套到 `current_action_companion_ids` 中所有角色
     - 0 個 companions = no-op；多個 = 全套用

3. Achievement evaluation:
   - 對每個 achievement NOT IN PlayerProgress.unlocked_achievements:
     evaluate unlock_conditions
     if true:
       PlayerProgress.unlocked_achievements.add(id)
       achieved_in_run.push(id)
       deferred_notifications.push({...})
       apply achievement.rewards effects（reducer 遞歸）

4. Drain pending_event_queue（FIFO）

5. Natural events scan（after-action 變體）：
   candidates = events filter ...
   sort by event id 字典序
   fire **at most 1**

6. 若 fire 的 event 含 choices:
   set ongoing_event = { event_id }
   RETURN

7. 若無 event fire 或 fire 過的 event 已完成（無 choices）:
   回 player view — 引擎不檢查特定資源
   玩家自由再做 actions / 透過 move_to_location 切換地點
   行動受 action.availability + resource_costs + max_per_turn 自然限制
   移動受 from.connections + target.discoverability 限制；移動本身不消耗資源
   要結束本回合一律靠玩家主動 派出 end_turn Intent
   UI 可依資源狀態提示玩家「結束本回合」（純 UI 行為，不在引擎合約裡）
```

---

## select_choice 處理

```
1. Validate:
   - session.kind === 'in_run'
   - run.ongoing_event === { event_id: intent.event_id }
   - event = content.events.get(intent.event_id)
   - choice = event.choices.find(c => c.id === intent.choice_id)
   - choice.requires (if any) passes?
   失敗 → error，state 不變

2. Apply choice:
   - 更新 event_log 對應 entry 的 choice_id
   - Apply choice.effects 依順序
   - 若 choice.branch_to_event_id:
     fire 該 event（recursive 進入 step 「Apply event」）
     skip 當前 event 的 outcomes
   - 否則:
     Apply event.outcomes 依順序

3. Clear run.ongoing_event

4. Achievement evaluation

5. Drain pending_event_queue

6. Natural events scan（同 after-action step 5）

7. 若新 event fire + 含 choices: set ongoing_event, RETURN
   否則: 回 player view 或結束本回合
```

---

## end_turn 處理

```
1. 評估 universe.turn.end_condition (若設定):
   if end_condition && evaluate(end_condition, run, progress):
     → run-end resolution（早於 total_turns）

2. 否則檢查 turn count:

若 current_turn < total_turns:
  1. 顯示 turn-end 結算 UI（前端 render；engine 把 deferred_notifications 給 UI）
  2. UI 確認後（隱式繼續）：
     - 清 deferred_notifications
     - current_location_id 重設為 universe.starting_location_id
     - Autosave SessionState
     - 進入 turn-start sequence（current_turn + 1）

若 current_turn === total_turns（最後一回合）:
  Run-end resolution（見下節）
```

---

## Run-end resolution

```
1. EndingResolver:
   candidates = endings filter trigger pass against final RunState
   if 空：error fallback to 「未命名的一年」
   group by priority desc
   take 最高 priority tier
   for each ending in tier:
     score = base 
           + Σ(personality[axis] × personality_vector[axis])
           + Σ(skills[skill] × skills[skill])
           + Σ(relationships[char] × relationships[char])
           + Σ(reputations[circle] × reputations[circle])
           + Σ(flag_bonuses[flag] if flags[flag])
           + custom score (if formula.custom)
   highest score wins; tie break by ending id 字典序

2. Apply selected ending.rewards effects

3. ThemeResolver:
   trajectory_id = ending.trajectory_id ?? 'default'
   PlayerProgress.locked_theme_id 沒設 → next run 用此 trajectory 的 theme

4. Update PlayerProgress:
   - unlocked_endings.add(ending.id)
   - tried_protagonist_ids.add(active_protagonist_id)
   - run_history.push({
       run_id, universe_id, protagonist_id,
       started_at, completed_at, ending_id,
       final_personality, final_skills,
       achievements_in_run, loadout_item_ids,
       content_snapshot_hash,
       intent_log,
       key_choice_summaries (derived)
     })
   - universe_completion[universe_id] 重算（totals 從當前 ContentLibrary 計數；unlocks 取 progress 與 content id 交集）

5. session.kind = 'run_ended'
   session.run = (final RunState)
   session.ending_id = (resolved ending id)

6. UI plays year-end ceremony
7. 玩家按「回主選單」→ engine.toMainMenu() → session.kind = 'main_menu'
```

---

## abandon_run 處理

```
1. （Mid-run abandon）丟棄 RunState 與 intent_log（不寫 run_history）
2. PlayerProgress 已累積的 unlocks（achievements / items 解鎖）保留
3. session.kind = 'main_menu'
```

---

## Resource 語意

- `effective_max` = `base_max` + Σ(active resource_modifiers where kind='max')
- `effective_per_turn` = `base_per_turn` + Σ(active resource_modifiers where kind='per_turn')
- 資源值受 `[0, effective_max]` clamp
- `resource_modifiers` 何時 active：
  - `expires_at_turn_end` 未設 → 全 run
  - `expires_at_turn_end` 設了 → 直到該 turn 結束（next turn-start step 2 移除）
- Item 帶來的 modifier：
  - **Loadout item**（kind='loadout'）的 effects 在 confirm_departure 時 reducer fold 套用，duration='this_run'
  - **Passive item**（kind='passive'）effects 是 **derived 不是 mutated**：
    - 引擎不 apply passive effects 進 reducer
    - 引擎查詢 effective max / per_turn 時 sum 進 base + 一般 modifiers + 所有 passive items 的 PassiveEffect（filter by activation_conditions）
    - PassiveEffect 限定為 `resource_max_modifier` / `resource_per_turn_modifier`（不允許 skill_add / personality_impact 等 mutation 型 effects）
  - **Consumable item**（kind='consumable'）只在 use_item Intent 時觸發、不持續

---

## RNG 語意

- `rng_state` = Mulberry32 32-bit seed
- 每次 `nextRng(state)` → `[0, 1) float`，回傳新 state（純函式）
- 用途：
  - Natural event probability roll（trigger pass 後才 roll）
  - 未來：對話變體選擇、隨機數值⋯
- Replay：同 initial seed + 同 intent_log + 同 content snapshot → byte-equal 結果

---

## Content snapshot

- ContentLibrary 載入時計算 `content_snapshot_hash = SHA-256(canonical({ universe, content }))`
  - canonical = sorted keys + no whitespace JSON
  - 同時涵蓋 Universe（turn 數、phase、resource、personality、starting_location、setup steps、themes、constants），否則 universe-only 變動會保留同 hash 但 replay 行為不同
- Run start 時記入 `RunState.content_snapshot_hash`
- Run end 時記入 `RunHistoryEntry.content_snapshot_hash`
- Replay：載入 RunHistoryEntry 時先驗證 hash 一致才繼續
  - hash 不一致 → 「無法 byte-equal replay」，UI 提示且不執行

---

## Mid-run content_version 變更

- Loader 載入 autosave SessionState（kind='in_run'）時:
  - 比對 `RunState.content_snapshot_hash` 與當前 ContentLibrary hash
  - 不一致 → **拒絕載入**
  - UI 顯示「此存檔屬於舊版本內容，無法繼續」
  - 提供唯一選項：「結束此 run（保留已解鎖成就 / item / endings）」
  - 玩家確認後 → SessionState 清除、PlayerProgress 保留 → 主選單

v1 不支援 mid-run migration（拒絕載入 + abandon 是唯一路徑）。
v1.5+ 可加「retain old content snapshot 讓 run 跑完」當補救路徑、不在 v1 範圍。

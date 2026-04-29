# 遊戲引擎初始設計

## 設計目標

建立一個**敘事 Roguelike 引擎**，第一部作品是校園日常視覺小說，但引擎本身必須支援：

1. **抽換 Universe**：完全不同題材、節奏、規模的作品
2. **增量擴充**：在同一 Universe 內事後追加角色、劇情、場景
3. **內容與邏輯分離**：所有內容以結構化資料（JSON）儲存，引擎只負責讀取與運行

> **核心設計原則**：引擎的程式碼裡不應該出現「週」「大學」「社團」等特定設定詞彙。這些都應該是資料層的一部分。

---

## 架構分層

引擎由五層組成，每層只依賴下層，不反向依賴：

```
┌─────────────────────────────────────┐
│  Mechanics（機制：回合循環、觸發引擎）  │  ← 程式碼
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

---

## 第一層：Universe（設定根）

定義整個世界的規則。**抽換 Universe 等於做新作品**。

```typescript
interface Universe {
  id: string
  name: string                    // 例：「大學第一年」
  description: string

  // 回合定義
  turn: {
    unit_label: string            // 例：「週」「天」「月相」「衝刺週期」
    total_turns: number           // 例：52、20、8
    phase_markers: PhaseMarker[]  // 階段標記，用來分段敘事
  }

  // 個性維度（建議 3–4 個）
  personality_dimensions: {
    axis_id: string
    pole_a_label: string          // 例：「獨處」
    pole_b_label: string          // 例：「群聚」
    initial_value: number         // 起始值（通常 0，範圍 -100 ~ +100）
  }[]

  // 名聲圈子的種類
  reputation_circles: {
    id: string
    name: string                  // 例：「文學社」「籃球隊」
  }[]

  // 資源類型（每回合可消耗的東西）
  resource_types: {
    id: string
    label: string                 // 例：「時間格」「體力」「金錢」
    per_turn_amount: number       // 每回合補充的量
  }[]

  // 全域常數
  constants: {
    intel_slots_per_run: number   // 每輪可帶入的情報數量
    personality_window_size: number  // 個性計算用的滑動視窗
  }
}
```

### Universe 範例對照

| 維度 | 校園劇 | 科幻艦船 | 職場新人 |
|------|--------|---------|---------|
| `unit_label` | 週 | 睡眠週期 | 衝刺週期 |
| `total_turns` | 52 | 30 | 12 |
| 個性軸 | 獨處↔群聚 / 守規矩↔不在乎 | 服從↔反叛 / 個人↔集體 | 任務↔關係 / 風險↔保守 |
| 名聲圈子 | 社團、系上、宿舍 | 軍官、工程、醫療 | 部門、跨團隊、客戶 |

---

## 第二層：Content（內容庫）

可以**增量擴充**的所有內容。每種內容都以獨立 JSON 檔儲存。

### Character（角色）

```typescript
interface Character {
  id: string
  display_name: string
  short_description: string

  // 該角色自身的個性座標
  base_personality: { [axis_id: string]: number }

  // 屬於哪些圈子
  affiliated_circles: string[]

  // 對主角不同個性的反應規則
  reaction_rules: {
    if_protagonist_traits?: PersonalityCondition
    if_relationship_above?: number
    response_modifier: ResponseModifier  // 影響對白語氣、選項可見性
  }[]

  // 何時/何地出現
  availability: {
    turn_range?: [number, number]
    locations?: string[]
    requires_flag?: string
  }

  // 該角色的個人事件鏈
  story_arc_event_ids: string[]
}
```

### Protagonist（可選主角）

```typescript
interface Protagonist extends Character {
  starting_personality_bias: { [axis_id: string]: number }
  starting_relationships: { [character_id: string]: number }
  starting_reputations: { [circle_id: string]: number }
  unique_event_pool: string[]   // 只有這位主角才會觸發的事件
}
```

> **設計重點**：Protagonist 繼承自 Character。這意味著當玩家選了 A 當主角時，B 自動成為一個有完整 reaction_rules 的「配角」，反之亦然。不需要為「A 視角的 B」「B 視角的 A」分別寫資料。

### Location（場景）

```typescript
interface Location {
  id: string
  name: string
  description: string
  tags: string[]                // 例：[安靜, 戶外, 社交]
  unlock_conditions?: Condition
  resident_character_ids: string[]
  available_action_ids: string[]
}
```

### Action（行動類型）

```typescript
interface Action {
  id: string
  label: string                 // 例：「自習」「找人聊天」
  resource_cost: { [resource_id: string]: number }
  personality_impact: { [axis_id: string]: number }
  flags_set?: string[]          // 執行後設定的旗標
  available_in_locations?: string[]
}
```

### Event（劇情片段）

**整個引擎最重要的單位**。

```typescript
interface Event {
  id: string
  title: string

  // 觸發條件（核心設計）
  trigger_conditions: {
    turn_range?: [number, number]
    location_id?: string
    after_action_id?: string
    personality_required?: PersonalityCondition
    relationship_required?: { character_id: string; min: number; max?: number }
    reputation_required?: { circle_id: string; min: number }
    intel_required?: string[]            // 需要某條情報帶入
    flags_required?: string[]
    flags_forbidden?: string[]           // 必須沒設過的旗標
    once_per_run?: boolean
    once_per_save?: boolean              // 跨輪只觸發一次
  }

  priority: number               // 多事件競爭時的優先級

  // 對白序列
  scenes: {
    speaker?: string             // 角色 id 或 narrator
    text: string                 // 對白或描述
    portrait_state?: string      // （可選）視覺狀態
  }[]

  // 玩家選擇
  choices: {
    text: string
    requires?: Condition         // 此選項是否可見/可選
    personality_impact?: { [axis_id: string]: number }
    relationship_impact?: { [character_id: string]: number }
    reputation_impact?: { [circle_id: string]: number }
    flags_set?: string[]
    branch_to_event_id?: string  // 分歧到另一個事件
  }[]

  // 結束後對狀態的影響
  outcomes?: {
    flags_set?: string[]
    achievements_check?: string[]  // 檢查是否達成這些成就
  }
}
```

### Achievement（成就）

```typescript
interface Achievement {
  id: string
  name: string
  description: string

  unlock_conditions: {
    flags_required?: string[]
    events_completed?: string[]
    relationship_thresholds?: { character_id: string; min: number }[]
    reputation_thresholds?: { circle_id: string; min: number }[]
    custom_predicate?: string    // 進階：自訂條件 ID
  }

  rewards_intel: string[]        // 解鎖哪些 Intel
}
```

### Intel（情報）

```typescript
interface Intel {
  id: string
  description: string            // 給玩家看的描述
  hint_text: string              // 帶入下輪後的提示文字

  effect: {
    unlock_event_id?: string     // 讓某事件變得可觸發
    reveal_location_id?: string  // 揭露某場景
    boost_initial_reputation?: { circle_id: string; amount: number }
    custom_effect?: string       // 進階：自訂效果 ID
  }

  slot_cost: number              // 佔用的情報槽位數，預設 1
}
```

---

## 第三層：State（單輪狀態）

每輪 Run 開始時初始化，結束時結算後清空。

```typescript
interface RunState {
  universe_id: string
  active_protagonist_id: string

  current_turn: number
  current_phase: string

  // 動態屬性
  personality_vector: { [axis_id: string]: number }
  personality_history: PersonalityImpact[]   // 滑動視窗用

  relationships: { [character_id: string]: number }
  reputations: { [circle_id: string]: number }
  resources: { [resource_id: string]: number }

  // 帶入的情報
  active_intel: string[]

  // 進度追蹤
  triggered_events: string[]
  achieved_in_run: string[]
  flags: Set<string>

  // Run 紀錄（給年度回顧用）
  action_log: { turn: number; action_id: string }[]
}
```

---

## 第四層：Meta（跨輪持久狀態）

```typescript
interface PlayerProgress {
  unlocked_achievements: string[]
  unlocked_intel_library: string[]
  tried_protagonist_ids: string[]

  run_history: {
    run_id: string
    universe_id: string
    protagonist_id: string
    completed_at: timestamp
    achievements_in_run: string[]
    final_personality: { [axis_id: string]: number }
    summary_data: any
  }[]

  universe_completion: {
    [universe_id: string]: {
      total_events: number
      seen_events: number
      total_intel: number
      collected_intel: number
    }
  }
}
```

> 在第一版可以全部存在 `localStorage`。

---

## 第五層：Mechanics（運行機制）

引擎的「動詞」——這層是程式碼，不是資料。

### 主回合循環

```
loop:
  1. 進入新 turn → 更新 phase_marker → 補充 resources
  2. EventTriggerResolver: 掃描所有 Event，找符合條件者
     - 若有強制觸發事件 → 執行該事件
     - 若無 → 進入 3
  3. 列出當前可用 Actions（依 location, character availability, intel）
  4. 玩家選擇 Action / Location / Character 互動
  5. ActionExecutor: 執行 action → 套用 personality_impact, resource_cost
  6. EventTriggerResolver: 再次掃描（action 後可能觸發新事件）
  7. EventRunner: 執行 event scenes & choices
  8. OutcomeApplier: 套用 outcomes、檢查 achievements
  9. AchievementChecker: 達成則寫入 PlayerProgress
  10. 進入下一 turn
end loop
```

### 核心模組

#### EventTriggerResolver

> 「給定當前 RunState，找出所有 trigger_conditions 全滿足的 Event，依 priority 排序，選一個。」

設計重點：**Event 不主動找玩家，而是引擎掃描全部 Event**。新增 Event 完全不需要改既有檔案。

```typescript
function resolveTriggerableEvents(state: RunState, content: ContentLibrary): Event[] {
  return content.events
    .filter(e => !state.triggered_events.includes(e.id) || !e.trigger_conditions.once_per_run)
    .filter(e => checkConditions(e.trigger_conditions, state))
    .sort((a, b) => b.priority - a.priority)
}
```

#### PersonalityResolver

個性是**最近 N 個選擇的加權平均**，不是單調累加。這讓個性可以隨時間自然變化。

```typescript
function updatePersonality(state: RunState, impact: PersonalityImpact, windowSize: number) {
  state.personality_history.push(impact)
  if (state.personality_history.length > windowSize) {
    state.personality_history.shift()
  }
  // 重新計算當前向量
  state.personality_vector = aggregateImpacts(state.personality_history)
}
```

#### CharacterReactionResolver

當需要某角色對主角做出反應時：

```typescript
function getCharacterReaction(charId: string, state: RunState): ResponseModifier {
  const char = getCharacter(charId)
  for (const rule of char.reaction_rules) {
    if (matchesPersonality(rule.if_protagonist_traits, state.personality_vector) &&
        matchesRelationship(rule.if_relationship_above, state.relationships[charId])) {
      return rule.response_modifier
    }
  }
  return DEFAULT_REACTION
}
```

#### IntelLoader

每輪開始時：

```typescript
function applyIntelToInitialState(state: RunState, selectedIntel: string[]) {
  for (const intelId of selectedIntel) {
    const intel = getIntel(intelId)
    if (intel.effect.unlock_event_id) {
      state.flags.add(`intel_unlocked_${intel.effect.unlock_event_id}`)
    }
    if (intel.effect.boost_initial_reputation) {
      state.reputations[intel.effect.boost_initial_reputation.circle_id]
        += intel.effect.boost_initial_reputation.amount
    }
    // ...
  }
}
```

---

## 資料夾結構建議

```
project/
├── engine/                    # 引擎程式碼（與內容無關）
│   ├── types.ts              # 所有 interface 定義
│   ├── resolvers/
│   │   ├── event_trigger.ts
│   │   ├── personality.ts
│   │   ├── character_reaction.ts
│   │   └── intel_loader.ts
│   ├── runners/
│   │   ├── turn_loop.ts
│   │   ├── event_runner.ts
│   │   └── action_executor.ts
│   └── persistence/
│       ├── run_state.ts
│       └── player_progress.ts
│
├── universes/                 # 各個 Universe 的資料
│   └── campus_year_one/      # 第一部作品
│       ├── universe.json     # Universe 定義
│       ├── characters/
│       │   ├── protagonist_a.json
│       │   ├── protagonist_b.json
│       │   ├── npc_*.json
│       ├── locations/
│       ├── actions/
│       ├── events/
│       ├── achievements/
│       └── intel/
│
└── ui/                       # 前端渲染層
    ├── scene_renderer.tsx
    ├── action_picker.tsx
    └── year_summary.tsx
```

---

## 設計時要時刻提醒自己的事

### ❌ 不要這樣寫

```typescript
// 把「週」寫死進引擎
function isExamWeek(turn: number): boolean {
  return turn === 17 || turn === 35
}

// 把「社團」寫死進引擎
function getClubReputation(state: RunState, club: string): number { ... }
```

### ✅ 應該這樣寫

```typescript
// 由 Universe 定義 phase_markers
function getCurrentPhase(turn: number, universe: Universe): string {
  return universe.turn.phase_markers.find(p => turn >= p.from && turn <= p.to)?.id
}

// 圈子是泛化的，不寫死
function getReputation(state: RunState, circle_id: string): number {
  return state.reputations[circle_id] ?? 0
}
```

### 隨時自問：「換成科幻劇還能用嗎？」

每次寫一個函數、定義一個資料結構時，問自己：「這段邏輯如果用在『太空艦船上的軍官生活』，需要改嗎？」如果需要改超過資料層，那就是設計沒有泛化好。

---

## 開發優先順序建議

1. **先寫 types.ts**：把所有資料結構先完整定義，這就是引擎的「合約」
2. **寫一個極小的 Universe**：例如「3 回合的微型場景」，只放 2 個角色、3 個事件
3. **跑通主回合循環**：能從 Turn 1 走到 Turn 3，過程中觸發至少 1 個事件
4. **加上 Achievement & Intel**：跑通跨輪流程
5. **這時引擎骨架完成**，再開始填校園劇的內容

> **關鍵心態**：開發引擎的前半段，產出的「遊戲」會非常粗糙難看，這是正常的。先讓骨架活起來，再讓血肉長出來。

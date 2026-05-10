# rolivino — Content Authoring Guide

寫一個 universe 的內容（events、characters、items、actions⋯）時的設計指南與 idiom。

引擎的型別定義在 `src/types/`。本文件補充那些 type 之外的**慣例與設計原則**——code comment 不會告訴你「為什麼」，這份文件會。

---

## 設計準則：個性是結果，不是 active 條件

**精確版**：個性軸不該決定**主角主動做什麼**（active），但**可以**影響**世界對主角的反應**（passive）。

| 條件用在 | Active / Passive | Personality 當條件 OK 嗎 |
|---|---|---|
| `Choice.requires` | Active（玩家主動選）| ❌ 不行 |
| `Action.availability` | Active | ❌ 不行 |
| `Event.trigger` | Passive（世界對主角的反應）| ✅ 可以 |
| Character.reaction_rules（NPC 怎麼回你）| Passive | ✅ 可以 |
| `Achievement.unlock_conditions` | Passive（事後判定）| ✅ 可以 |
| `Ending.trigger` | Passive（事後判定）| ✅ 可以 |
| Random event 的 probability tier | Passive | ✅ 可以 |

**為什麼？** 玩家選擇 Choice / Action 是**塑造**主角個性的方式。如果 Choice 的可選性又被當下個性 gate，會強迫玩家反推自己的個性值，破壞心理測驗式體驗。但「某個學長願不願意搭理你」這種**世界對你的反應**自然受你個性影響——這是隱性的、玩家不需反推就能感覺到。

### 範例（合規）

```jsonc
// Event：嚴肅學長只在守規矩玩家身上發生
{
  "id": "ev_serious_senior_advice",
  "trigger": {
    "type": "and",
    "conditions": [
      { "type": "phase", "phase_id": "general" },
      { "type": "at_location", "location_id": "library" },
      { "type": "personality_in_range", "axis_id": "compliance", "min": 50 }
    ]
  }
}

// Character reaction：學長對直率的人比較友善
{
  "id": "char_senior_chen",
  "reaction_rules": [
    {
      "if_protagonist_traits": { "type": "personality_in_range", "axis_id": "expression", "min": 30 },
      "response_modifier": { "tone": "warm", "extra_relationship_per_chat": 5 }
    }
  ]
}
```

### 範例（違反）

```jsonc
// ❌ Choice 不該被個性 gate
{
  "text": "舉手提問",
  "requires": { "type": "personality_in_range", "axis_id": "expression", "min": 30 }
}
// 應該：玩家始終可以舉手；effects 才反映個性影響
// 「舉手」這個動作本身在塑造個性，不該被個性篩走
```

---

## 個性數學模型：cached vector + 不對稱阻力

引擎不保留 personality history 的滑動視窗。`personality_vector` 是單一 cached 狀態，每個 `personality_impact` effect 用以下公式更新：

```
For axis A on impact i:
  v = vector[A]
  extremity = (|v| / 100)^2
  is_along = sign(i) == sign(v) || v == 0
  
  alpha = 1 - (is_along
                ? universe.constants.personality_resistance_along
                : universe.constants.personality_resistance_against) * extremity
  
  v_new = clamp(v + alpha * i, -100, 100)
```

**為什麼這樣？**
- 中性玩家（v≈0）：選擇影響直接（α≈1）→ 個性快速浮現
- 極端玩家（|v|≈100）：拉回特別難（against 阻力大）→ 個性凝固
- 從不丟掉「過去的個性」— 不管多久前的選擇，只要曾推到極端就會殘留

**Recursive College 的調校（`resistance_along=0.7`、`resistance_against=0.95`）下的落地值：**

| 當前 v | 順向 +5 落地 | 反向 -5 落地 |
|---|---|---|
| 0 | +5.00 | -5.00 |
| ±50 | ±4.13 | ∓3.81 |
| ±80 | ±2.76 | ∓1.96 |
| ±95 | ±1.84 | ∓0.71 |
| ±100 | ±1.50 | ∓0.25 |

「年輕時欺負過人，老了想完全洗白幾乎不可能」就是 against=0.95 的數學表達。

設計者可以調 universe.constants 改變個性「軟硬度」：
- 想讓玩家容易切換人設（更輕快） → 兩個 resistance 都調低
- 想讓極端結局更稀有 → 拉高 along 阻力（推到極端難）
- 想讓「黑化」/「洗白」更困難 → 拉高 against 阻力

---

## 設計準則：Choice 條件要設遠一點

「一開始就通過」的條件**沒有意義**。Choice.requires 應該反映**玩家累積的真實狀態**。

### 好的條件

```
relationship_in_range  你和這個人關係要夠好才能約他出門
skill_in_range         運動技能練起來才能參加長跑
flag_set               必須先發生過某個 prerequisite event
reputation_in_range    某個圈子內有點名氣才能拿到資源
resource_in_range      要有錢 / 體力 / 時間
item_grant 後的 flag   持有某 item 才能解鎖
```

### 壞的條件

- `personality_in_range`（見上一節）
- 純 `turn_in_range` 沒搭配其他（用得 lazy）
- 起始狀態剛好就過的（如 `expression >= 0` 對新玩家就過）

### Pattern：建立距離

```
turn 1:  「想自我介紹給班花」  ← 永遠可選（建立關係）
turn 5:  「邀她去學餐」         ← requires relationship >= 20（已建立熟識）
turn 10: 「跟她說喜歡她」       ← requires relationship >= 50（已建立親近）
turn 15: 「告白」               ← requires relationship >= 80（接近親密）
```

每個 choice 的條件比前一個遠一步，玩家需要持續經營才能解鎖。**這就是 VN 該有的張力。**

---

## 設計準則：unmet_hint 用敘述句、不顯示數字

當 Choice 的 requires 沒滿足而 grayed，可以用 `unmet_hint` 給玩家**描述性提示**：

```json
"unmet_hint": "你和林同學還不夠熟"
"unmet_hint": "你的運動技能還不夠"
"unmet_hint": "你身上錢不夠"
```

**不要寫**：「需要 relationship >= 50」「需要 athletic >= 30」這種露出數字的版本。維持 VN 的文字質感。

---

## 設計準則：隨機事件要有情境條件

**「校貓擋路」不會在教室裡發生。**

隨機事件除了 probability，要透過 trigger conditions 限定情境：

| 隨機事件 | trigger | 為什麼 |
|---|---|---|
| 校貓擋路 | at_location ∈ [校園小徑、校門口、後操場] | 室內不會有貓 |
| 走廊偶遇學長 | at_location = 系館走廊 + phase ≠ 期末考 | 期末考週大家都去圖書館 |
| 收到家裡訊息 | at_location = 宿舍 | 在學校時不會收家訊 |

**所有 random event 都該至少有 location 條件**（除非真的全校都可能發生，但這種事件少）。

---

## 設計準則：限制重複頻率

`max_occurrences_per_run` 用來避免**同一個隨機事件在一輪重複到玩家厭煩**。

| 事件類型 | 建議 cap |
|---|---|
| 全 universe 唯一型（單次劇情） | once_per_run + max_occurrences 1（其實 once_per_run 就夠） |
| 角色互動型（你和 X 在咖啡廳） | max 2-3 次 / run |
| 純氛圍 filler（校貓、學長偶遇） | max 3-5 次 / run |
| 每週都該發生（如「課堂日常」） | 不設 cap，但 probability 別 = 1 |

---

## Probability Tier（隨機事件機率分級）

不同強度的事件對應不同 probability tier：

| Tier | probability | 使用場景 |
|---|---|---|
| 必然 | 1（預設） | 一般 natural event；條件滿足就觸發 |
| 常見 | 0.3 - 0.6 | 同條件的兩三個 variation 之一 |
| 稀有 | 0.05 - 0.2 | flavor 事件、有趣不必要的彩蛋 |
| 非常稀有 | 0.01 - 0.05 | 整輪可能完全不見、看到很特別的事件 |

**設計策略**：稀有事件**多種類**（玩家平均每輪會遇到幾個）；非常稀有事件**少種類但記憶點強**（玩家可能聊到「我有一輪遇到⋯」）。

---

## Event 的三種型態

實作上是 `forced` flag 與 `probability` 的組合。三種常見模式：

### Forced event
```
forced: true
probability: (忽略)
```
Turn-start 強制觸發。用於儀式性事件、phase 切換的固定劇情、tutorial。

### Natural event
```
forced: false（預設）
probability: 1（預設）
```
Conditions 滿足必然觸發。多數劇情事件屬於這種——玩家做特定 action / 處於特定情境 → 事件發生。

### Random event
```
forced: false
probability: < 1
max_occurrences_per_run: 設定 cap
```
有機率才觸發。強烈建議搭配 location / phase 條件。

---

## Effects 套用順序有意義

`Effect[]` 是 reducer fold——按陣列順序套用，後面的 effect 看得到前面 effect 改完的 state。

```json
"effects": [
  { "kind": "skill_add", "skill_id": "academic", "amount": 10 },
  { "kind": "achievement_check", ... }   // 看的是已加 +10 後的學業
]
```

寫的時候有意識地排序：**先變化、再判定**。

---

## Choice → Effects → Branch 的順序

玩家選了 choice 後：
1. Choice.effects 套用（state 變動）
2. Choice.branch_to_event_id 跳到下一個 event（如果有）
3. 若無 branch：Event.outcomes 套用、event 結束

**branch_to_event_id 之後的事件看到的是 effects 套用過的 state。** 這允許「選某選項 → 改寫關係 → 進入因關係改變才會解鎖的衍生事件」這種流程。

---

## once_per_run vs once_per_save

| 屬性 | 用途 | 引擎自動管理 |
|---|---|---|
| `once_per_run` | 此事件在當前 run 只觸發一次 | 是（自動 set 內部 flag `__event_seen_<id>__`） |
| `once_per_save` | 此事件在 PlayerProgress 內所有 runs 加總只觸發一次 | 是（查 run_history 判定） |

**once_per_save 用得很少**——只用於：tutorial / 第一次玩才看到的歡迎 / 全局 N 輪才解鎖的特殊獨白。

---

## Scene 寫作慣例

- `speaker`：character_id 給角色對白，`'narrator'` 給旁白，`undefined` 給純描述
- `portrait_state`：character 的 portrait 變體（'smile' / 'shocked' / 'thoughtful'⋯）；speaker 是 narrator/undefined 時忽略
- `text`：對白寫成自然口語、不要過度文學化（除非角色設定就是文藝）
- `background_override`：少用，只在戲劇效果（閃回、夢、特殊場景）時開

---

## Choice 寫作慣例

- `id`：在所屬 event 內唯一。replay log + 未來 aggregate stats（「N% 玩家選此選項」）會用到
- `text`：以**第一人稱動作**開頭，像「認真聽他說」「舉手問他」「裝沒看到」——不要 meta 化（如「選擇 A」）
- 至少 2 個 choices（如有 choices）；常見 3-4 個
- 一個 choice 應該對應**有意義的個性 / 關係 / skill 影響**——不要寫「點繼續」這種無內容選項

---

## Event = Storylet（rolivino 的命名選擇）

VN + roguelike 結合的學術 / 業界術語常稱「**storylet**」（Failbetter《Fallen London》發明、《Wildermyth》延伸的 modular narrative unit）。**rolivino 的 `Event` 就是 storylet**——只是叫不同名字。

對應關係：

| Storylet 概念 | rolivino 對應 |
|---|---|
| Prerequisites（前置條件） | `Event.trigger: Condition` |
| Guard clauses（守衛條件） | `Event.trigger` 含 `flag_not_set` / `event_seen_this_run` 等 |
| Repetition control | `once_per_run` / `once_per_save` / `max_occurrences_per_run` |
| Storylet organization | `arc_id` / `sequence_index` / `tags` |
| Causality update | `effects` / `outcomes` / flag mutations |
| Pearl（劇情）/ String（系統迴圈）| Event = pearl；map+actions+turn loop = string |
| Dynamic casting（角色綁定） | v1 hard-code `character_id`；v1.5 加 `cast_roles` ADR |

### 弱 Storylet 的 lint warnings

Content lint 應 warn 以下 anti-pattern：

- **Random event 缺情境條件**：probability < 1 但 trigger 沒 location / phase 約束 → warn
- **trigger 太弱**：trigger 只有 `turn_in_range`、無其他 prerequisite → warn（事件太通用、會頻繁觸發）
- **Once-per-run 缺元資料**：once_per_run=true 但無 arc_id / tags → warn（孤兒事件難管理）
- **Route event 缺 guard**：Arc 內的 events 缺 `flag_not_set` 或 `event_seen_this_run` → warn（會無限重複）

### 設計指引

寫一個新 event 時的 self-check：

1. **Trigger 是否同時含「what scenario」+「state guard」？**（如：`at_location` + `flag_not_set`）
2. **是否屬於某個 arc？** 若是，標 `arc_id` 並考慮 `sequence_index`
3. **Repetition 控制了嗎？** 故事性 event 必有 `once_per_run`；filler 必有 `max_occurrences_per_run`

---

## Pre-action Randomness（Setting 用、Pre-act）

VN + Roguelike 設計準則：**隨機性應該設置 context（玩家做選擇之前），而不是 punishing post-choice 隱藏 RNG**。

### 好的隨機（pre-action）

- 隨機 daily rumor 出現（玩家還沒選地點）→ 玩家**看到**之後再決定走哪
- 當天可用的 companion 變化（玩家還沒選 action）→ 玩家**看到**清單再選
- Turn-start 隨機 weather modifier（影響資源 / 個性 trigger）→ 玩家**看到**之後決定怎麼利用
- Random natural event 在 action 後觸發（pre-choice random，不是 hidden post-choice 判定）

### 不好的隨機（post-action hidden）

- 玩家選「告白」→ 隱藏 RNG 決定成功 / 失敗 → 玩家無法策略
- 玩家花 expensive resource 做某 action → 隱藏 roll 把 effect 砍半 → 純挫折
- 玩家做某 choice → 隱藏 weighted choice 跳轉 → 看不到因果

### 含意

- **Event probability 是 pre-action**（natural scan 在 action 之後 / before next 玩家輸入）— OK
- **Choice.requires** 過了就過了，**不**該再有「但 30% 機率失敗」的隱藏判定
- **Effects** 數值是固定的；不該寫成「relationship +10 ± 5」這種隨機
- 若需要不確定性，**前置展示**：用一個 forced/random event 揭示「今天霧很大」（modifier 顯示）→ 玩家後續決策有 informed feedback

---

## 為什麼引擎不提供 first-class「Intel」型別

歷史上引擎曾考慮把跨 run 玩家知識做成 first-class `Intel` content type — 玩家在 codex 看條目、帶進 run 後解鎖事件 / 場景。**這個設計被否決。**

### 原因

> 你帶了 Intel 卡給主角，卻是給玩家參考說你解鎖了什麼，那不是反而很出戲嗎？通常是變成一個 perk（例如每週多一格時間），反而不太應該用這個來篩劇情，因為會有很重的「我就是靠上一輪這個道具進到這裡的」之類的作業感。

問題不是「引擎缺少表達跨 run 知識的型別」，而是「**把跨 run 知識做成可篩劇情的 gating 機制本身就會破壞沈浸感**」。

### 現有設計如何替代

| 跨 run 知識的需求 | 現有機制 |
|---|---|
| 玩家自己記得「上輪我在第 5 週見到誰」 | **玩家腦袋**。不需要資料層 |
| 主角實體持有跨 run 帶入的東西（perk）| `Item` Category A（loadout） |
| 解鎖過的成就 / endings 視覺化展示 | Codex meta UI（讀 PlayerProgress） |
| 玩家「策略性選擇」帶什麼進新 run | 選 ≤3 個 unlocked items |

「玩家記得、主角不記得」的張力由**玩家腦袋 + 自由策略選擇**實現，**不**透過遊戲內顯式 UI 展示「你解鎖了哪些 Intel」。後者會把探索感換成 checklist 感。

### 對作者的含意

- 不要在內容裡寫「玩家曾解鎖某 Intel 才能看到此事件」這種 gate
- 跨 run effect 用 Item 表達（永久 perk）或 Achievement → unlock_item（庫擴增）
- in-run 探索資訊（玩家「發現」某事）用 **flag** 表達：玩家在當前 run 進度過某 event 而觸發 flag
- run 結束 → flag 重設 → 下 run 玩家**自己**選擇要不要再走那條路（用自己的記憶決策）

---

## Item 三分類與劇情 gating 規則

引擎支援三類 item，每類劇情 gating 規則不同：

### Category A — Loadout（Pre-run 帶入）
- effects 只能是純機制 perks（resource_*_modifier、skill_starting_modifier 等）
- **絕對禁止** gate 劇情：不可在 effects 裡 set flag、queue event；其他內容也不該用 `item_in_loadout` 條件鎖事件 / choice 整段內容
- 唯一允許的「item_in_loadout 引用」：對白變體（如 NPC「我看你今天帶了 X」）— 這是 narrative dressing，不是 gating
- **為什麼？** Loadout 來自跨 run，用它 gate 劇情 = 玩家會感受「我必須先去刷出 item 才能看這段」的作業感

### Category B — Passive（in-run 取得，被動效果）
- 玩家在 run 中透過事件 / shop 取得，effects 持續生效（while held + activation_conditions 滿足）
- 可以是純機制（modifier-style）或 0-effect 的「key 道具」（純粹用於被檢查）
- **可以** gate 劇情：location 用 `item_in_inventory` 條件解鎖、event 用該條件觸發、choice 用該條件 require
- 為何 B 可以 gate？因為 item 是 in-run 取得，gating 等於「先做 X 才能解鎖 Y」這種**run 內的進展感**，不是跨 run 的作業感

### Category C — Consumable（in-run 使用後消耗）
- 玩家透過 use_item Intent 主動使用、effects 一次性、count -1
- **可以** gate 劇情：常見模式「給某 NPC X」「用 X 開鎖」
- 同 B：in-run 進展感、不是作業感

### 速查

| 條件 | 用在 | 允許嗎 |
|---|---|---|
| `item_in_loadout` | Choice.requires / Event.trigger 鎖整段劇情 | ❌ 禁止 |
| `item_in_loadout` | 對白變體選擇（同 event 內不同 scene 文字） | ✅ OK |
| `item_in_inventory` | Choice.requires / Event.trigger / Location.discoverability | ✅ OK |

---

## Arc 編寫慣例（dev-time metadata）

`Event` 有三個 dev-time 欄位**不影響 runtime**：

| 欄位 | 用途 |
|---|---|
| `arc_id?: string` | 同 arc 的 events 共享此 id |
| `sequence_index?: number` | arc 內事件的建議順序（visualization / lint 用） |
| `tags?: string[]` | 自由分類 |

### Arc 是什麼

在內容上，「arc」 = 圍繞同一主題或角色的一連串相關 events。例：
- `arc_id: "chen_friendship"` — 與陳學長的友情線
- `arc_id: "extreme_underground"` — 校園地下王極端結局線
- `arc_id: "main_story"` — 跨多週的主線

### 為什麼 Runtime 不讀 arc

Runtime 只看 trigger / effects，不在乎 arc 結構。原因：保持引擎泛用——arc 是內容組織概念、不是行為機制。

### Arc 對 dev / lint / authoring 的好處

- **Content lint** 規則：`arc_id 相同的 events 應有 sequence_index 形成 chain`
- **Visualization tool**：把 arc 視覺化為流程圖（哪個 event 接哪個）
- **LLM batching**：產生同 arc 內容時保持人物語感、節奏一致
- **Voice consistency check**：傳同 arc_id 所有 events 給 LLM 做整體 review

### 實務建議

- **小 arc**（≤ 5 events）：用同 arc_id + sequence_index 標即可
- **大 arc**（> 10 events）：考慮拆成子 arc（如 `chen_friendship_act1` / `_act2` / `_climax`）
- **trigger 銜接**：sequence_index 是建議順序、不是強制——實際銜接靠 flag / event_seen_this_run condition

```jsonc
// 例：陳學長友情 arc
{
  "id": "ev_chen_act1_first_meeting",
  "arc_id": "chen_friendship",
  "sequence_index": 1,
  "tags": ["chen", "intro"],
  "trigger": { ... at_location library + relationship_chen<10 },
  ...
}
{
  "id": "ev_chen_act2_coffee",
  "arc_id": "chen_friendship",
  "sequence_index": 2,
  "tags": ["chen", "deepening"],
  "trigger": {
    "type": "and",
    "conditions": [
      { "type": "event_seen_this_run", "event_id": "ev_chen_act1_first_meeting" },
      { "type": "relationship_in_range", "character_id": "char_senior_chen", "min": 30 }
    ]
  },
  ...
}
```

---

## item_in_loadout — 嚴格使用規則

`Condition.item_in_loadout` 檢查玩家在 pre-run 是否帶了某 item。**強大但容易導致作業感**——以下規則由 lint 強制：

| Condition 用在 | `item_in_loadout` 是否允許 |
|---|---|
| `Event.trigger` | ✅ 允許，**但**同 arc_id 內必須有 alternative event 覆蓋 no-loadout 情境（lint 檢查） |
| `Choice.requires` | ✅ 允許，**但**同 event 內必須有 non-loadout-gated alternative choice |
| `Action.availability` | ❌ 禁止（actions 是玩家主動，loadout-gating active = 作業感） |
| `Achievement.unlock_conditions` | ❌ 禁止（achievement 應該靠 in-run 努力，不是帶東西進來） |
| `Ending.trigger` | ❌ 禁止（同上邏輯） |
| `Location.discoverability` | ❌ 禁止（location-gating active = 作業感） |

`item_in_inventory`（Category B/C）任意 context 都允許（in-run 取得，沒作業感問題）。

### 正面範例（OK）

```jsonc
// NPC 對白變體（dialog dressing only）
{
  "id": "ev_100_chen_01_meet_with_charm",
  "arc_id": "chen_friendship",
  "trigger": {
    "type": "and",
    "conditions": [
      { "type": "at_location", "location_id": "library" },
      { "type": "item_in_loadout", "item_id": "item_lucky_charm" }
    ]
  },
  "scenes": [{ "speaker": "char_senior_chen", "text": "我看你今天帶了那個吊飾。" }]
}
{
  "id": "ev_100_chen_01_meet_default",
  "arc_id": "chen_friendship",
  "trigger": {
    "type": "and",
    "conditions": [
      { "type": "at_location", "location_id": "library" },
      { "type": "not", "condition": { "type": "item_in_loadout", "item_id": "item_lucky_charm" } }
    ]
  },
  "scenes": [{ "speaker": "char_senior_chen", "text": "嘿學弟。" }]
}
```

兩個 events 同 arc，覆蓋 with/without loadout 兩個分支 → lint pass。

### 反面範例（不行）

```jsonc
// ❌ 沒有 alternative — 沒帶 charm 玩家完全看不到此事件
{
  "id": "ev_100_chen_01_secret",
  "trigger": { "type": "item_in_loadout", "item_id": "item_lucky_charm" },
  "scenes": [...]
}
```

---

## Shop 設計規則

`Shop.listings` 中允許的 item 類型受 v1 規則限制：

1. **Shops 只賣 passive + consumable items**（loadout 不能進 listings）
2. **Loadout library 解鎖只能透過 achievement.rewards 的 unlock_item effect** — shop 買不到任何 loadout
3. **Unique passive item**（item.unique=true）已在 inventory 時嘗試購買 → ReducerResult.error `invalid_intent` reason `already_have_unique_item`
4. **Consumable** 購買累加 in_run_inventory 的 quantity
5. **Price 解析順序**：`ShopListing.price` > `Item.default_price`；兩者皆無 → content lint error

### 範例

```jsonc
// content/shops/convenience_store.json
{
  "id": "shop_convenience_store",
  "name": "便利商店",
  "listings": [
    { "item_id": "item_energy_drink", "price": { "resource_id": "money", "amount": 50 } },
    { "item_id": "item_textbook",      "price": { "resource_id": "money", "amount": 300 } }
  ]
}

// content/locations/main_gate.json
{
  "id": "main_gate",
  "name": "校門口",
  "tags": ["outdoor"],
  "available_action_ids": ["enter_shop"],
  "shop_id": "shop_convenience_store"
}
```

---

## Event ID 命名 convention

Event id 字典序 = forced scan + natural scan 的觸發順序。**改 id = 改 runtime 行為**。建議命名空間：

| Prefix | 用途 |
|---|---|
| `ev_000_<name>` | 全局 ritual events（orientation / midterm / finals / anniversary 等） |
| `ev_100_<arc>_<n>_<name>` | Arc / route events（如 `ev_100_chen_01_meet`） |
| `ev_500_<location>_<name>` | Location-bound natural events |
| `ev_900_random_<name>` | Random / filler events |
| `ev_999_<name>` | True-end gate events |

### 為什麼這樣分

- 數字 prefix 確保 forced scan 先 fire 全局 ritual（ev_000_*）→ 再 fire arc events（ev_100_*）→ ⋯
- 數字保留中間段（ev_200_/300_/400_）給未來插入新類別不用大幅 rename
- Arc 內 sequence_index 仍然是建議順序（runtime 不讀），但 prefix 數字確保正確的 turn-start scan 順序

### Lint 規則

- Event id 不符 prefix pattern → warn
- 同前綴 + 同 arc_id 缺 sequence_index → warn
- ID rename 是 breaking change — 需要 schema_version bump

---

## Companion effects 用法限制

`relationship_add_companions` / `relationship_set_companions` 從 `RunState.current_action_companion_ids` 取目標：

- ✅ 用在 **Action.effects**：套到當下選的 companion(s)
- ✅ 用在 **Event.outcomes** 後續同 turn 觸發的事件：current_action_companion_ids 還在，套到該 action 的 companions
- ✅ 用在 **Choice.effects** 同上
- ❌ 用在 **forced events** at turn-start：current_action_companion_ids 已 reset = [], 套了等於 no-op（lint warn）
- ⚠️ 用在 **queued events**：fire 時 current_action_companion_ids 仍是該 turn 最後一次 action 的 companions（合理）；queue 跨 turn 則為 no-op

### Lint 規則

- `_companions` effect 用在 forced events（forced=true）→ warn（沒 companion context）
- `_companions` effect 用在 turn-start scan 觸發的 events → warn

如果想表達「對某個特定角色 +N」而非 companion，用 `relationship_add` (具名) 不要用 `_companions`。

---

## Custom Handler Governance

`Condition.custom` / `Effect.custom` / `ScoreFormula.custom` 是引擎的 escape hatch — 內容創作者能透過它表達引擎不直接支援的邏輯。**強大但危險**。

### 強制規則

1. **Namespace by universe id**：handler 註冊時帶 universe id（同名 handler 在不同 universe 可獨立實作）
2. **必須註冊**：未註冊的 custom handler id 在 content lint 階段直接 error
3. **必須有單元測試**：同 PR 必須附 handler 的測試（覆蓋 happy path + 邊界）
4. **必須有文件**：handler 的 purpose / args / 回傳值需在 `docs/custom_handlers.md`（暫未存在；首次用 custom 時建立）

### Handler ID 命名規則

**Handler id 表達 mechanic、不表達 setting noun。**

| 範例 | OK / Bad |
|---|---|
| `has_any_relationship_above_threshold` | ✅ 純機制（適用任何 universe） |
| `count_items_with_tag` | ✅ 純機制 |
| `score_extremity_distance` | ✅ 機制 |
| `is_exam_week` | ❌ "exam" 是 setting noun → 應寫成 `phase: 'exam_week'` Condition |
| `met_chen_at_library` | ❌ 寫死角色 + 地點 → 應寫成複合 Condition |
| `university_credit_check` | ❌ "university" / "credit" 是 setting noun |

### Content lint 規則

未來 lint CLI 會強制：
- handler id 含 universe-banned setting noun（如 `exam` / `club` / `university` / `magic`）→ warn
- 引用未註冊的 handler id → error
- handler 有註冊但無測試 → warn

### 何時用 custom

**用之前先問**：能用 typed Condition / Effect / ScoreFormula 表達嗎？

| 需求 | 不要用 custom，改用⋯ |
|---|---|
| 「個性軸 X 在範圍內」| `personality_in_range` |
| 「擁有道具 X」| `item_in_inventory` |
| 「曾達到此 achievement」| `achievement_unlocked` |
| 「在某地做某事後」| `at_location` + `last_action_was` |
| 「3 連週做某 action」| ⚠️ 需 custom（state-dependent，沒 typed）|
| 「個性極端度 score」| ⚠️ 需 custom score_formula handler |
| 「跨多角色關係加總」| ⚠️ 需 custom |

最後三個是合法 custom 用例。前 4 個用 typed 即可。

---

## 引擎擴充點 — 嵌入小遊戲 / 自訂玩法

引擎核心是 VN-style scenes/choices，但設計時預留三條擴充路徑：

### 路徑 A — Custom Effect / Condition（無 UI、最輕量）

```jsonc
{ "kind": "custom", "effect_id": "your_custom_logic", "args": { ... } }
```

引擎啟動時註冊 handler。適合：一次性 game-specific 計算、複合條件、特殊獎勵流程。**沒有自己的 UI 渲染**。

### 路徑 B — Action 子類型擴充（小遊戲、商店 sub-UI）

未來 Action 可以是 discriminated union：
```typescript
type Action =
  | { kind: 'standard'; effects: Effect[]; ... }
  | { kind: 'mini_game'; mini_game_id: string; mini_game_args: ... }
  | { kind: 'shop'; shop_id: string }
```

執行時 engine dispatch：standard 走一般流程、mini_game 把控制權給 registered handler、shop 開商店面板。**有獨立 UI**。

### 路徑 C — Event 子類型擴充（事件中嵌小遊戲）

同樣 Event 可以 discriminated：standard event 用 scenes/choices；special-kind event 自訂 mini-game playback。intro_scenes → mini-game → outcomes_resolver 套對應 effects。

### 何時用哪條

| 需求 | 用路徑 |
|---|---|
| 連續 N 週做某事的成就判定 | A（custom condition） |
| 複合算式的 effect | A（custom effect） |
| 籃球小遊戲、節奏小遊戲、棋類 | B 或 C |
| 商店買道具（內建） | B（shop kind，v1 規劃） |
| 心理測驗式插曲 | C（mini-game inside event） |

**v1 預設只實作 A 與 shop 變體。** 需要真實小遊戲時再擴 B/C — 架構不阻止。

---

## 設計準則：Random event 的條件範例（修正版「校貓擋路」）

```json
{
  "id": "ev_random_campus_cat",
  "trigger": {
    "type": "and",
    "conditions": [
      { "type": "phase", "phase_id": "general" },
      { "type": "or", "conditions": [
          { "type": "at_location", "location_id": "campus_path" },
          { "type": "at_location", "location_id": "main_gate" },
          { "type": "at_location", "location_id": "back_field" }
      ]}
    ]
  },
  "probability": 0.05,
  "max_occurrences_per_run": 3,
  "scenes": [...],
  "choices": [...]
}
```

`general` phase + 戶外 location + 5% 機率 + 一輪最多 3 次。期望「玩家偶爾會遇到，但不會煩」。

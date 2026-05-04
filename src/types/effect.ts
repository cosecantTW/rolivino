/**
 * Effect — 對 RunState / PlayerProgress 的純 mutation。
 *
 * 引擎多處共用：
 * - Choice.effects（玩家選了選項套用）
 * - Event.outcomes（event 結束無條件套用）
 * - Item.effects（item 帶入 / 使用時套用）
 * - PreRunSetupStep options 的 effects（pre-run 配置時套用）
 *
 * 與 Condition 對應：Condition 是純述詞（讀），Effect 是純變換（寫）。
 * 引擎以 reducer 模式套用：`(state, effect) → newState`，無副作用、deterministic。
 *
 * Effect 結構為 discriminated union — 每個 kind 有 unique `kind` 字面值。
 * Pre-run 階段使用的子集是 PreRunEffect（在 universe.ts），其中只允許 mutation
 * 不依賴運行狀態的 effects。
 */
export type Effect =
  // === Resources ===

  /** 資源 +N（自動 clamp 到 effective max） */
  | { kind: 'resource_add'; resource_id: string; amount: number }

  /** 資源直接設為某值（自動 clamp 到 [0, effective_max]） */
  | { kind: 'resource_set'; resource_id: string; value: number }

  /**
   * 修改資源的 effective max（不影響當前值，但限制未來 clamp 上限）。
   * duration: 'this_run' 整輪有效；'this_turn' 只到回合結束
   */
  | {
      kind: 'resource_max_modifier';
      resource_id: string;
      delta: number;
      duration: 'this_run' | 'this_turn';
    }

  /**
   * 修改資源的 effective per_turn 補充量（如 item「+1 時間格 / 週」）。
   * duration: 'this_run' 整輪有效；'this_turn' 只到回合結束
   */
  | {
      kind: 'resource_per_turn_modifier';
      resource_id: string;
      delta: number;
      duration: 'this_run' | 'this_turn';
    }

  // === Personality ===

  /**
   * 對個性軸打一個 impact（推進 personality_history 滑動視窗，重算 vector）。
   * 不是直接設值；是「最近 N 個選擇的加權平均」的下一筆。
   */
  | { kind: 'personality_impact'; axis_id: string; amount: number }

  // === Skills ===

  /** Skill 累積值 +N（clamp 到 [0, max]） */
  | { kind: 'skill_add'; skill_id: string; amount: number }

  /** Skill 直接設值（clamp 到 [0, max]） */
  | { kind: 'skill_set'; skill_id: string; value: number }

  // === Reputation ===

  /** 對某圈子的 reputation +N */
  | { kind: 'reputation_add'; circle_id: string; amount: number }

  /** 對某圈子的 reputation 直接設值 */
  | { kind: 'reputation_set'; circle_id: string; value: number }

  // === Relationship ===

  /** 對某角色的 relationship +N */
  | { kind: 'relationship_add'; character_id: string; amount: number }

  /** 對某角色的 relationship 直接設值 */
  | { kind: 'relationship_set'; character_id: string; value: number }

  // === Flags（in-run boolean 旗標）===

  /** 設定旗標 */
  | { kind: 'flag_set'; flag: string }

  /** 清除旗標 */
  | { kind: 'flag_clear'; flag: string }

  // === Items（運行中取得 / 消耗）===

  /** 把 item 放進 in-run inventory（事件給道具、shop 購買） */
  | { kind: 'item_grant'; item_id: string }

  /** 從 in-run inventory 消耗 item（單次使用品） */
  | { kind: 'item_consume'; item_id: string }

  // === Event chaining ===

  /** 把另一個 event 排進「下次 trigger 掃描」優先觸發 pool（用於敘事連鎖） */
  | { kind: 'queue_event'; event_id: string }

  // === Cross-run（PlayerProgress mutation，謹慎使用）===

  /**
   * 解鎖一個 item 進 PlayerProgress.unlocked_item_library（下次 run 可選帶入）。
   * 通常由 Achievement 的 outcome 觸發；event 直接解鎖較少見
   */
  | { kind: 'unlock_item'; item_id: string }

  // === Escape hatch ===

  /**
   * 自訂 effect。引擎啟動時註冊 customEffects registry：
   * `{ [effect_id]: (state, progress, args) => { state, progress } }`
   *
   * **使用前先確認沒有 typed effect 可表達** —
   * custom 失去型別保護、AI 內容生成不友善、跨 universe reuse 困難
   */
  | { kind: 'custom'; effect_id: string; args?: Record<string, unknown> };

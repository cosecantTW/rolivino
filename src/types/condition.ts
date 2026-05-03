/**
 * Condition — 條件述詞。
 *
 * 引擎內部多處共用同一套 Condition 系統：
 * - Event.trigger（事件觸發）
 * - Choice.requires（選項可見/可選）
 * - Achievement.unlock_conditions（成就解鎖）
 * - Action.availability（map node 可選性）
 * - Ending.trigger（年末判定）
 * - Location.discoverability（map 節點顯隱）
 *
 * Condition 是**純述詞**：給定 (RunState, PlayerProgress) 回傳 boolean，無副作用。
 * 副作用統一由 Effect / Outcome 系統處理。
 *
 * 結構為 discriminated union — 每個 condition kind 有 unique `type` 字面值，
 * 內含必要欄位。Zod 校驗 + LLM 內容生成都受惠於此明確結構。
 *
 * 範圍類 condition（personality_in_range / skill_in_range / etc.）：
 *   - 只給 min → "value >= min"
 *   - 只給 max → "value <= max"
 *   - 兩者都給 → 區間（含端點）
 *   - 兩者都不給 → vacuous true（content lint 應 warn）
 *
 * **重要：本 union 不含 `intel_active` / `intel_known`。**
 * Intel 是 Slay the Spire 風的 relic（機制 perk），絕不用來篩劇情，
 * 否則會引發「我就是靠上一輪這個道具進到這裡的」作業感。
 * 參見 project memory 原則 3「Intel as Relics」。
 */
export type Condition =
  // === 邏輯組合 ===

  /** 全部子條件成立。空 conditions 陣列 = vacuous true */
  | { type: 'and'; conditions: Condition[] }

  /** 任一子條件成立。空 conditions 陣列 = vacuous false */
  | { type: 'or'; conditions: Condition[] }

  /** 子條件不成立 */
  | { type: 'not'; condition: Condition }

  // === 時間 / 階段 ===

  /** 當前 turn 在 [from, to] 範圍內（含端點） */
  | { type: 'turn_in_range'; from?: number; to?: number }

  /**
   * 當前 phase ID 等於指定值。
   * 含 universe.turn.default_phase.id（無覆蓋的 turn 也算 default phase）
   */
  | { type: 'phase'; phase_id: string }

  // === 個性向量（軸值），玩家不直接看到、僅引擎使用 ===

  /** 指定軸的個性值在範圍內 */
  | { type: 'personality_in_range'; axis_id: string; min?: number; max?: number }

  // === 技能（in-run 累積值） ===

  /** 指定 skill 的 in-run 當前值在範圍內 */
  | { type: 'skill_in_range'; skill_id: string; min?: number; max?: number }

  // === 關係 / 名聲 / 資源 ===

  /** 對指定角色的 relationship 值在範圍內 */
  | { type: 'relationship_in_range'; character_id: string; min?: number; max?: number }

  /** 對指定圈子的 reputation 值在範圍內 */
  | { type: 'reputation_in_range'; circle_id: string; min?: number; max?: number }

  /** 指定資源的 effective 當前值在範圍內（已套用 modifiers） */
  | { type: 'resource_in_range'; resource_id: string; min?: number; max?: number }

  // === 場景 / 動作 ===

  /** 玩家當前位置 = 指定 location */
  | { type: 'at_location'; location_id: string }

  /** 本回合最近一個被執行的 action = 指定 action */
  | { type: 'last_action_was'; action_id: string }

  // === 主角 ===

  /** 當前 run 的主角 = 指定 protagonist */
  | { type: 'protagonist_is'; protagonist_id: string }

  // === Flags（state 旗標）===

  /** 當前 run 中此 flag 已被設過 */
  | { type: 'flag_set'; flag: string }

  /** 當前 run 中此 flag 從未被設過 */
  | { type: 'flag_not_set'; flag: string }

  // === 事件 / 成就歷史 ===

  /** 此 event 已在當前 run 觸發過 */
  | { type: 'event_seen_this_run'; event_id: string }

  /**
   * 此 event 曾在任意 run 觸發過。
   * 引擎查 PlayerProgress.run_history[].triggered_event_summaries
   */
  | { type: 'event_seen_ever'; event_id: string }

  /** 此 achievement 已解鎖（PlayerProgress.unlocked_achievements） */
  | { type: 'achievement_unlocked'; achievement_id: string }

  // === Escape hatch（最後手段，遊戲特有 logic）===

  /**
   * 自訂述詞。引擎在啟動時註冊 customPredicates registry：
   * `{ [predicate_id]: (state, progress, args) => boolean }`
   *
   * **使用前先確認沒有 typed condition 可表達** —
   * custom 失去型別保護、AI 內容生成不友善、跨 universe reuse 困難。
   */
  | { type: 'custom'; predicate_id: string; args?: Record<string, unknown> };

// Note: evaluator 簽名（純函式 (Condition, RunState, PlayerProgress) → boolean）
// 在 RunState（階段 4）+ PlayerProgress（階段 9）齊備後於 mechanics 層定義。

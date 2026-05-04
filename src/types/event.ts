/**
 * Event — 引擎最重要的內容單位。
 *
 * 一個 event 包含：
 * - 觸發條件（trigger: Condition）
 * - 對白序列（scenes: Scene[]）
 * - 玩家選項（choices?: Choice[]）
 * - 結束結算（outcomes?: Effect[]）
 *
 * 設計重點：
 * - **Event 不主動找玩家** — 引擎掃描所有 events 找 trigger 滿足者
 *   這意味著新增 event = 新增一個 JSON 檔，完全不需要改既有檔案
 * - 有 `forced` 旗標的 event 在 turn-start 強制觸發（如儀式性事件、phase 切換）
 * - 一般 event 在每個 action 之後掃描；若 `probability < 1` 進行 RNG roll
 * - 多事件同時觸發時依序播放（無 priority）
 */

import type { LocalizedString } from './universe';
import type { Condition } from './condition';
import type { Effect } from './effect';

/**
 * Scene — event 中的單一對白 / 描述片段。
 * 一個 event 含多個 scenes，玩家在 textbox 中順序看完。
 */
export interface Scene {
  /**
   * 說話者：character_id（一般角色）、'narrator'（旁白）、或 undefined（純描述、無 speaker name）
   */
  speaker?: string;

  /** 對白 / 描述文字（玩家可見） */
  text: LocalizedString;

  /**
   * 此 scene 中 speaker 的立繪狀態（如 "happy"、"shocked"、"thoughtful"）。
   * 由 Character.portraits[portrait_state] 查找實際圖檔。
   * Speaker 是 'narrator' 或 undefined 時忽略
   */
  portrait_state?: string;

  /**
   * 背景插畫 override（不指定則用當前 location 的預設 background）。
   * 用於戲劇效果（如閃回、夢境、特殊場景）
   */
  background_override?: string;
}

/**
 * Choice — Event 中玩家可選的單一選項。
 *
 * 條件不滿足時的處理：
 * - `unmet_display: 'gray'`（預設）= 灰色不可選，玩家看到「我有此選項但不夠條件」
 * - `unmet_display: 'hide'` = 完全藏起來，玩家不知此選項存在（用於避免劇透）
 */
export interface Choice {
  /** Choice ID（在所屬 event 內 unique，replay log + analytics 用） */
  id: string;

  /** 玩家可見選項文字 */
  text: LocalizedString;

  /** 玩家選此選項所需的條件。未滿足時的呈現由 unmet_display 控制 */
  requires?: Condition;

  /** 條件未滿足時的呈現策略（預設 'gray'） */
  unmet_display?: 'gray' | 'hide';

  /** 玩家選此選項時套用的 effects（可累加多個） */
  effects?: Effect[];

  /**
   * 選此選項後立即跳到指定 event（敘事分支）。
   * 與 effects 同時存在時：先套 effects、再跳 event
   */
  branch_to_event_id?: string;
}

/**
 * Event — 引擎最重要的內容單位。
 *
 * 內容作者寫一個 event 為一個 JSON 檔放 content/events/。
 * Engine 載入 ContentLibrary 時自動納入 trigger pool，無需註冊。
 */
export interface Event {
  /** Event ID，全 universe 內 unique */
  id: string;

  /** 內部 / 設計用的 title（可能用於 dev 工具，玩家通常看不到） */
  title: LocalizedString;

  /**
   * 觸發條件。引擎在掃描時對 (RunState, PlayerProgress) 評估此 Condition。
   * 滿足才有資格觸發；實際是否觸發還看 forced / probability。
   */
  trigger: Condition;

  /**
   * Forced events：在 turn-start 強制觸發（不參與 natural event 掃描）。
   * 用於儀式性事件、phase 切換、特定週的固定劇情（如校慶、期末考事件）。
   * 預設 false。
   */
  forced?: boolean;

  /**
   * 自然 event 觸發時的機率 roll（0-1）。
   * 1 = 必然（預設）；< 1 = 隨機 filler（如「校貓擋路」3% 機率）。
   * Forced events **忽略** 此欄位。
   * Random 經 RunState.rng_state seeded RNG，replay 確定性保留。
   */
  probability?: number;

  /**
   * 此 event 在當前 run 只觸發一次（防止重複）。
   * 引擎透過 flag 自動管理：觸發後自動 set `__event_seen_<id>__` flag。
   */
  once_per_run?: boolean;

  /**
   * 此 event 在 PlayerProgress 內所有 runs 加總只觸發一次（極稀有事件、tutorial 用）。
   * 引擎查 PlayerProgress.run_history[].triggered_event_summaries 判定。
   */
  once_per_save?: boolean;

  /** 對白 / 描述序列（順序播放） */
  scenes: Scene[];

  /**
   * 玩家選項；無 choices 表示純展示型 event（看完 narrator scenes 自動結束）。
   * 有 choices 但全 grayed/hidden 則以引擎安全網處理（顯示「沉默」選項）
   */
  choices?: Choice[];

  /**
   * Event 完整結束時無條件套用的 effects（不論玩家選哪個 choice）。
   * 常用於設定 "event seen" flag、加成 reputation 等通用後處理
   */
  outcomes?: Effect[];
}

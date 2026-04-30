/**
 * Universe — 設定根。定義整個世界的規則。
 *
 * 抽換 universe = 做新作品。引擎程式碼絕不能假設任何 universe 的具體內容。
 * 詳見 docs/adr/002-five-layer-architecture.md。
 */

/**
 * 玩家可見字串。可以是純字串（單語系）或 locale → 字串 map（多語系）。
 *
 * 引擎透過 `localize(value, locale)` helper 解析。v1 內容用純字串即可；
 * 未來升級為多語系時，schema 不破壞 — 同一欄位自動接受
 * `{ "zh-TW": "遞迴大學", "en": "Recursive College" }` 形式。
 */
export type LocalizedString = string | Record<string, string>;

/**
 * 個性軸定義。每個 universe 通常 4-6 個軸。
 * 玩家的個性向量是「最近 N 個選擇」在這些軸上的加權平均（見 PersonalityResolver）。
 *
 * 設計建議：軸應該是**獨立可量測的二極張力**。
 * 過多軸會讓 personality_impact 設計時無法兼顧；過少則無法承擔多元結局。
 */
export interface PersonalityDimension {
  /** 機器內部 ID，永遠英文（如 "social"）。對齊內容檔的 personality_impact 引用 */
  axis_id: string;
  /** 軸的負端 label，玩家可見 */
  pole_negative_label: LocalizedString;
  /** 軸的正端 label，玩家可見 */
  pole_positive_label: LocalizedString;
  /** 起始值（範圍 -100 ~ +100，通常 0 = 軸中央） */
  initial_value: number;
}

/** 名聲圈子定義。圈子是 universe 內人物歸屬的群體類型。 */
export interface ReputationCircle {
  id: string;
  /** 玩家可見名稱 */
  name: LocalizedString;
}

/**
 * 資源類型定義。每回合會消耗 / 補充的東西（如時間、體力、金錢）。
 *
 * **per_turn_amount 與 max 是 base 值。**
 * 道具 / intel / achievement 可以透過 RunState 上的 resource_modifiers
 * 對特定資源做加成或限制；引擎在每回合補充與 cap 時讀的是 effective 值，
 * 不是這裡的 base 值。
 */
export interface ResourceType {
  id: string;
  /** 玩家可見 label */
  label: LocalizedString;
  /** 每回合自動補充量（base）。0 = 不自動補；負值 = 自動消耗 */
  per_turn_amount: number;
  /** 上限（base）。超過此值的補充會被 clamp */
  max?: number;
}

/** Phase marker — 把特定 turn 範圍命名為儀式階段（如「迎新」「期中考」）。 */
export interface PhaseMarker {
  id: string;
  /** 玩家可見名稱 */
  name: LocalizedString;
  /** 包含的 turn 範圍（含端點） */
  from: number;
  to: number;
}

/**
 * 動態 theme — 對應一條 trajectory（書呆 / 社交 / 戀愛 ⋯）的 token palette。
 * 詳見 docs/adr/004-dynamic-theming-primitive.md。
 */
export interface Theme {
  /** trajectory ID（如 "scholarly"、"default"） */
  id: string;
  /** 玩家可見描述（settings 鎖定 UI 用） */
  display_name: LocalizedString;
  /** CSS variable tokens。引擎讀來注入 :root */
  tokens: Record<string, string>;
}

/** Universe — 整個世界的規則根。 */
export interface Universe {
  /** Universe ID，全域唯一 */
  id: string;
  /** 玩家可見名稱 */
  name: LocalizedString;
  /** Universe 簡介，主選單可顯示 */
  description: LocalizedString;

  // === 版本控制（save migration 用）===

  /** 引擎 schema 版本。rolivino 釋出 breaking schema 變更時 bump */
  schema_version: number;
  /** 此 universe 內容版本。內容大改時 bump，觸發舊存檔遷移 */
  content_version: number;

  // === 回合結構 ===

  turn: {
    /** 一回合的單位顯示文字（如 "週" / "天" / "月相"） */
    unit_label: LocalizedString;
    /** 總回合數（一個 run 跑幾 turn） */
    total_turns: number;
    /**
     * 預設 phase — 沒被任何 phase_marker 覆蓋的 turn 都算這個 phase。
     * 多數作品大部分回合是 routine，少數是儀式高峰，所以用 default + sparse marker 模式。
     */
    default_phase: { id: string; name: LocalizedString };
    /** 特殊 phase markers — 不必涵蓋全部 turn，只標儀式階段 */
    phase_markers: PhaseMarker[];
  };

  // === 個性 / 圈子 / 資源 ===

  personality_dimensions: PersonalityDimension[];
  reputation_circles: ReputationCircle[];
  resource_types: ResourceType[];

  // === 全域常數 ===

  constants: {
    /** 玩家每輪可帶入的 intel 數量上限 */
    intel_slots_per_run: number;
    /** 個性向量的滑動視窗大小（最近 N 個選擇加權） */
    personality_window_size: number;
  };

  // === 動態 theme 系統 ===

  /**
   * 動態主題 palette。
   * key = trajectory ID（與 ThemeResolver 算出的分類對齊）
   * 必須含 "default" — 首次玩家、settings 鎖定者、無對應 trajectory 時 fallback
   */
  themes: Record<string, Theme>;

  // 注：available_protagonist_ids 不在 Universe 上 —
  // ContentLoader 掃描 characters/ 找 is_protagonist=true 的角色作為可選主角。
  // 注：pre-run setup（如選課 / 帶 intel）由 PreRunIntent 序列驅動，定義於階段 5。
}

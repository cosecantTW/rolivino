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
 * **個性軸的具體值在遊戲中完全不展示給玩家**（連 HUD 縮圖都不顯示）。
 * 心理測驗式體驗：玩家靠自己感受、year-end ceremony 才 reveal 軌跡。
 */
export interface PersonalityDimension {
  /** 機器內部 ID，永遠英文（如 "social"）。對齊內容檔的 personality_impact 引用 */
  axis_id: string;
  /** 軸的負端 label（year-end ceremony 用） */
  pole_negative_label: LocalizedString;
  /** 軸的正端 label（year-end ceremony 用） */
  pole_positive_label: LocalizedString;
  /** 起始值（範圍 -100 ~ +100，通常 0 = 軸中央） */
  initial_value: number;
}

/**
 * 技能類型定義（學業 / 體能 / 文藝 / 音樂 / 社交 等）。
 *
 * **與 Personality 不同：技能是 in-run 累積值，run 結束歸零**（保 roguelike 純度）。
 * 跨 run 累積屬於 PlayerProgress，不在 Skill 範疇。
 *
 * 與資源不同：Skill **不會在每回合自動扣除或補充**，只透過 actions / events 主動修改。
 */
export interface SkillType {
  id: string;
  /** 玩家可見 label（如「學業」） */
  label: LocalizedString;
  /** 玩家可見描述（settings / Codex / hover 用） */
  description?: LocalizedString;
  /** 起始值（通常 0） */
  initial_value: number;
  /** 最大值（典型 100） */
  max?: number;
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
 * 道具（Intel/Relic）可透過 RunState 上的 resource_modifiers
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
 * 數值 → 文字描述的對應帶。
 *
 * 引擎用來把 skill / relationship / reputation 的內部數字轉為玩家可見的隱性敘述
 * （如 "擅長"、"親近"、"小有名氣"），維持 VN 的文字質感、避免暴露遊戲化的數值。
 *
 * Bands 由低到高排列（依 `from`）。引擎以 `value` 找最大且 `from <= value` 的 band。
 */
export interface DescriptorBand {
  /** 此 band 起點（含）。最小 band 的 from 應對齊整體最低值（如 skill=0、relationship=-100） */
  from: number;
  /** 玩家可見的描述 label */
  label: LocalizedString;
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

/**
 * Pre-run setup 的單一步驟。Pre-run 是有序步驟列表，引擎按順序執行 UI。
 *
 * v1 三種 kind；未來增加新 kind（slider / multi_select / text_input 等）
 * 加進 union 即可，schema 不破壞。
 */
export type PreRunSetupStep =
  /** 選主角 — 引擎自動從 Character.is_protagonist=true 抓 */
  | { kind: 'select_protagonist' }

  /** 離散選項（如選課）— 玩家從 N 個 preset 選一個，每個 preset 套用不同 starting modifiers */
  | {
      kind: 'discrete_choice';
      step_id: string;
      title: LocalizedString;
      description?: LocalizedString;
      options: DiscreteChoiceOption[];
    }

  /** 選 Item loadout — 從 PlayerProgress.unlocked_item_library 挑 ≤max_slots */
  | { kind: 'select_items'; max_slots: number }

  /** 啟程確認 modal */
  | { kind: 'departure_confirmation' };

/** discrete_choice 的單一選項 */
export interface DiscreteChoiceOption {
  id: string;
  label: LocalizedString;
  description?: LocalizedString;
  /** 套用此選項時，run 起始 RunState 的 mutations */
  effects?: PreRunEffect[];
}

/**
 * Pre-run effect — 套用到 initial RunState 的修改。
 * 完整語意（與 Outcome / Intel.effect 共用）在 stage 5 Intent / Effect 階段定義。
 */
export type PreRunEffect =
  /** 每回合資源補充量加減（如選課額外吃 N 格時間） */
  | { kind: 'resource_per_turn_modifier'; resource_id: string; delta: number }
  /** 起始資源值加減 */
  | { kind: 'resource_starting_modifier'; resource_id: string; delta: number }
  /** 起始 skill 值加減 */
  | { kind: 'skill_starting_modifier'; skill_id: string; delta: number }
  /** 起始 reputation 加減 */
  | { kind: 'reputation_starting_modifier'; circle_id: string; delta: number }
  /** 起始 flag 設定 */
  | { kind: 'set_flag'; flag: string };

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

  // === 個性 / 技能 / 圈子 / 資源 ===

  personality_dimensions: PersonalityDimension[];
  skill_types: SkillType[];
  reputation_circles: ReputationCircle[];
  resource_types: ResourceType[];

  // === 全域常數 ===

  constants: {
    /** 個性向量的滑動視窗大小（最近 N 個選擇加權） */
    personality_window_size: number;
  };

  // === Pre-run setup ===

  /** Pre-run 步驟，按陣列順序展示給玩家 */
  pre_run_setup_steps: PreRunSetupStep[];

  // === 數值 → 描述對應（隱性敘述用） ===

  /**
   * 把 skill / relationship / reputation 的數值轉成玩家看到的文字描述。
   * 個性軸**不**列在這裡——個性完全不展示。
   */
  descriptors: {
    skill: DescriptorBand[];
    relationship: DescriptorBand[];
    reputation: DescriptorBand[];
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
}

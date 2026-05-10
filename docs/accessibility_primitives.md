# rolivino — Accessibility Primitives

引擎層提供無障礙 hook，UI 層實作具體控制。Universe 內容須遵守 alt text 慣例。

---

## 引擎層責任

### 內容 alt text 欄位

引擎已在 type 預留：

| 欄位 | 用途 |
|---|---|
| `Scene.portrait_alt` | 該 scene 中 speaker portrait 的描述（TTS / 視障用戶） |
| `Scene.background_alt` | 該 scene background_override 的描述 |
| `Character.portrait_alts` | per-portrait_state 的 alt text map |
| `Location.background_alt` | location 預設背景的 alt text |

### TTS-friendly text extraction

引擎提供純函式 helper（mechanics/extractors）：

```typescript
function extractSceneNarration(scene: Scene, character?: Character): string {
  // 回傳 TTS 用的純文字（含 speaker 名稱 + alt text + 對白）
  // 如：「林雨芷（微笑）：嗨，學長。」
}

function extractChoiceNarration(choice: Choice, condition_state: 'available' | 'gray' | 'hide'): string {
  // 回傳 TTS-friendly 選項描述（含 unmet_hint 若 grayed）
}
```

UI 層接收這些字串後送 Web Speech API / 螢幕閱讀器。

### Reduced-motion / no-flash hooks

引擎不直接實作動畫，但**內容 / UI 層**該檢查 `window.matchMedia('(prefers-reduced-motion)')` 並讓玩家可手動覆寫（settings）。

引擎合約：所有 cinematic 動畫（year-end ceremony、theme switch、ending reveal）必須**可被 reduced-motion 完全停用、改為 instant fade**。

---

## UI 層責任

### Settings（不在 RunState — 不影響遊戲邏輯）

```typescript
interface AccessibilitySettings {
  text_size: 'small' | 'medium' | 'large' | 'x-large';
  line_height: 'tight' | 'normal' | 'relaxed';
  textbox_opacity: number;  // 0..1
  contrast_mode: 'default' | 'high';
  reduced_motion: boolean;
  no_flash: boolean;
  tts_enabled: boolean;
  font_family: 'default' | 'atkinson_hyperlegible' | 'opendyslexic';
}
```

存在 localStorage（不在 SessionState，不進 replay）。

### 鍵盤導覽

- **方向鍵** + **Enter** 選擇 map node / action / choice
- **Esc** 開選單 / 結束 run modal
- **Tab** focus 移動
- **空白鍵** 推進 scene（同點擊 textbox）

### Focus 管理

- Modal 開啟時 focus trap
- Year-end ceremony 結束 focus 回主選單按鈕
- Map 重渲染時 focus 維持當前 location

### Self-voicing / TTS

- 每個 scene、choice、TurnEnd 結算卡讀出
- 選項 grayed 時讀出「{label} —（{unmet_hint}）」
- 玩家在 settings 可關閉

### 字體

預載 / 提供：
- **Atkinson Hyperlegible**（低視力友善，distinct letterforms）
- **OpenDyslexic**（防字母翻轉）
- **Noto Sans TC**（繁體中文預設）

---

## 內容慣例（Content authoring）

### Portrait alt text

每個 character 的每個 portrait_state 必須有對應 alt text（lint warn 缺漏）：

```jsonc
{
  "id": "char_senior_chen",
  "portraits": {
    "neutral":    "characters/chen/neutral.webp",
    "smile":      "characters/chen/smile.webp",
    "thoughtful": "characters/chen/thoughtful.webp"
  },
  "portrait_alts": {
    "neutral":    "陳學長，平靜的表情",
    "smile":      "陳學長，溫暖地微笑",
    "thoughtful": "陳學長，雙眉微皺、若有所思"
  }
}
```

### Scene 級 alt（特殊場景才需要）

當場景含特殊 background_override 或情緒明顯的 portrait_state，可在 scene 內直接補：

```jsonc
{
  "speaker": "char_senior_chen",
  "portrait_state": "shocked",
  "portrait_alt": "陳學長震驚地後退一步",
  "text": "什麼？這不可能⋯"
}
```

通常 scene 級 alt 可省略（fallback 到 character.portrait_alts），但情緒爆點建議補。

### Background 描述

Location 預設背景在 character availability、location naming 之外另寫：

```jsonc
{
  "id": "library",
  "name": "圖書館",
  "background_image": "locations/library.webp",
  "background_alt": "圖書館午後，陽光從高窗斜射進排排書架"
}
```

---

## Content lint 規則

### Required（block release）

- 引用的 image asset 缺對應 alt text → error（per character / per location）
- TTS 不可達的內容（如 image-only event 沒 alt） → error

### Recommended（warn）

- Scene 含 emotional `portrait_state`（"shocked" / "blushing" 等）但無 scene-level `portrait_alt` → warn（fallback 到 character 的 alt 也可，但建議 override）
- Choice 條件未滿足卻無 `unmet_hint` → warn（玩家不知為何 grayed）
- Background 引用 location 的 default 但 location 無 alt → warn

---

## 視覺安全

### Flash safety
- 任何閃爍動畫（screen flash、portrait shake-flicker）必須 respect `no_flash` setting
- 預設**不**用 strobe-style flash

### Motion safety
- Year-end personality trajectory 動畫必須 reduced-motion-aware（停用 = instant fade）
- Theme switch transition reduced-motion = instant swap

### Contrast
- DESIGN.md 的 theme palette 必須對 contrast_mode='high' 有對應 high-contrast variant
- WCAG AA 對比度（4.5:1 文字 / 3:1 大字）為基線

---

## v1 vs v1.5

### v1 必做
- 所有 alt text 欄位（type 已加）
- Reduced-motion / no-flash settings 合約
- 鍵盤導覽 + focus 管理
- 字體切換（Atkinson / OpenDyslexic）
- Content lint 對 alt 缺漏的 warning

### v1.5 補
- 完整 TTS 整合（Web Speech API）
- WCAG AA 完整審查
- High-contrast theme 變體
- Content lint 升級為 error level

---

## 不在引擎合約內

UI / build / deploy 層的事：
- Browser compat（minimum supported version）
- HTTPS 政策
- 廣告無障礙
- 第三方 SDK 無障礙

這些由具體 game project（如 recursive_college）的 release checklist 處理。

# 遊戲自訂模擬規則：引擎擴充設計草案

更新：2026-10-17，依 candidate_city 數值玩法與原創事件修訂。狀態：實作者提案，未改引擎程式。使用者不需選 hook／runner 架構；驗收聚焦可玩、可保存、可換劇本。

需求來源：`candidate_city`，六都舞台、約三十秒一週的選戰 roguelike。遊戲設計見 [產品概述](../../candidate_city/docs/PRODUCT_OVERVIEW.md)。本文件是提案，不取代現有型別與 [runtime_flow.md](runtime_flow.md)。

## 1. 目標與邊界

讓遊戲專案定義自己的局勢狀態、每回合模擬與最終結算，同時保留引擎的內容載入、行動、事件、成就與結局。引擎程式不包含選民、得票、媒體或國家等題材名詞；它只執行由應用程式註冊的規則。

不重寫 reducer，不建立動態外掛市場，不從內容 JSON 或 pass code 載入可執行程式，不增加 runtime LLM。遊戲演算法留在遊戲專案；JSON 與資產繼續沿用 universe 打包流程。

劇本可改城市、週數與候選人數。短模式每週一主決策、一插曲，不能被 VN 自動掃描額外抽卡；玩家結果只有票數、得票率、投票率、催票率、輸贏與至多一句建議。

## 2. 已確認的現況與缺口

| 現況證據 | 可沿用能力 | 本需求缺口 |
|---|---|---|
| `src/types/intent.ts`、`src/engine/reducer.ts` | 自訂 condition、effect、score registries 已存在且 reducer 有傳遞 | Web `state.ts` 沒有注入 registries；部分 Web availability 判斷也沒帶入 custom predicates |
| `src/engine/resource.ts` | 被動資源修飾與 activation condition | 資源查詢自行建立 context，沒有傳入 custom predicates；需要與 runner 統一 |
| `src/types/runstate.ts` | 單局狀態、行動紀錄、事件紀錄、seed 與 RNG state | 沒有遊戲專屬的結構化狀態與結果 |
| `src/engine/reducer.ts` 的 `handleEndTurn` | 資源轉換、終局判定、推進回合 | 沒有每回合更新遊戲局勢的 hook，包含最後一回合 |
| `src/engine/ending.ts` | 條件過濾、priority、score tie-break | score 是挑選敘事結局，不是模擬結果；predicate 與 score 不應抽亂數或改 state |
| `src/web/state.ts` | React session/progress state | 目前沒有實際的存檔持久化；重新整理會失去進度。這是程式現況，不應因文件提到 autosave 就當作已完成 |
| `src/engine/content_hasher.ts` | universe/content JSON 的 SHA-256 | 不涵蓋遊戲規則程式；相同內容與 seed 搭配不同規則不能保證相同結果 |
| `src/cli/pack_universe.ts`、`src/web/server.ts` | JSON/資產打包與 universe API | 複製內容不會自動把遊戲的 TypeScript 模組編入瀏覽器 |
| `src/web/components/RunEndScreen.tsx` | 結局、reveal scenes 與基本摘要 | 沒有遊戲自訂精簡結果與報告分享的位置 |

## 3. 方案比較

| 方案 | 優點 | 限制 | 結論 |
|---|---|---|---|
| 只用 custom effect，加一個最後強制事件開票 | 改動少，適合驗證極簡玩法 | 結算依賴事件排序與是否被對話中斷；複雜狀態難以保存 | 僅適合拋棄式實驗 |
| 可選 mechanics module + 結構化 state + 明確 lifecycle | 舊 universe 可不使用；新遊戲擁有自己的演算法；結算可測試 | 需要補 runner、存檔及呈現接線 | 建議採用 |
| 動態載入任意程式的 plugin framework | 可擴充範圍最大 | 版本、部署、權限與除錯成本超過第一版需要 | 暫不採用 |

## 4. 建議合約

以下名稱為 review 提案，尚未存在於程式。型別放在新檔 `src/types/mechanics.ts`，由 `src/index.ts` 匯出。

```ts
export type JsonValue =
  | null | boolean | number | string
  | JsonValue[] | { [key: string]: JsonValue };

export interface MechanicsDeclaration {
  module_id: string;
  module_version: string;
  config: { [key: string]: JsonValue };
}

export interface MechanicsState {
  module_id: string;
  module_version: string;
  data: JsonValue;
  result?: JsonValue;
}

export interface MechanicsInput {
  run: Readonly<RunState>;
  progress: Readonly<PlayerProgress>;
  config: MechanicsDeclaration['config'];
}

export interface MechanicsOutput {
  run: RunState;
  progress: PlayerProgress;
}

export interface MechanicsModule {
  id: string;
  version: string;
  validateConfig(config: MechanicsDeclaration['config']): void;
  validateState(state: MechanicsState): void;
  initialize(input: MechanicsInput): MechanicsOutput;
  endTurn(input: MechanicsInput): MechanicsOutput;
  finalize(input: MechanicsInput): MechanicsOutput;
}
```

`RunState`、`PlayerProgress` 為既有型別，範例的 import 在實作時依檔案位置補入。引擎提供 JSON 邊界與 lifecycle，遊戲提供型別化的內部資料驗證，例如 `CandidateCityState`。`Readonly` 不是深層不可變保證，仍須用凍結輸入的測試檢查純函式合約。

新增可選欄位：

- `Universe.mechanics?: MechanicsDeclaration`：遊戲選用的規則及設定；設定放在 universe 內，納入既有內容 hash，不另加 loader 不認識的 JSON 目錄。
- `RunState.mechanics?: MechanicsState`：保存遊戲局勢與已結算結果。
- `ReducerContext.mechanicsModules?: Record<string, MechanicsModule>`：由應用程式註冊的可信模組。
- `RunHistoryEntry.mechanics_summary?: { module_id: string; module_version: string; result: JsonValue }`：模組 id、版本與最終結果；開發紀錄保留在終局存檔，先不無限累積完整逐回合狀態。

沿用既有 custom effects/predicates；它們透過 `run.mechanics.data` 讀寫遊戲資料。模組的 `validateState` 在載入存檔及成功 dispatch 提交前執行。所有 numbers 必須有限，禁止 NaN/Infinity、循環參照、Map、函式與 Date。

三個 hook 都必填；不需要其中某步的遊戲回傳未變更的輸出。不再增加任意 `after_every_intent` hook，也不建立第二套 action dispatch。

## 5. 執行順序

### 開局

1. 解析宣告，檢查註冊模組 id/version 與 config。
2. 建立現有基本 RunState；若選用 mechanics，先建立 identity/data 外殼並執行 `initialize`。
3. 套用既有 discrete choices 與 loadout effects。
4. 沿用既有資源 clamp、turn-start 與事件流程。

初始化早於 loadout effects，讓開局道具的 custom effect 可以修改已初始化的遊戲資料。不依賴道具修改初始化順序。initialize 從 active protagonist 與 config 取得背景。

### `end_turn`

```text
檢查 session 與待選事件
  → 既有 end_turn_conversions
  → mechanics.endTurn（以正在結束的 current_turn 執行）→ 成就檢查
  → 檢查 end_condition / total_turns
      ├─ 未結束：current_turn + 1 → 既有 turn-start
      └─ 結束：mechanics.finalize → 成就檢查 → resolveEnding → rewards → history
```

- 最後一回合也必須更新一次，才開票。
- `finalize` 產生具體結果；ending predicates 讀取結果，決定敘事結局。
- 每個 hook 修改 state 後檢查成就；finalize 必須寫入 result，終局成就可讀取結果。沒有 mechanics 的 universe 保留原次序，不藉本需求改寫舊行為。
- 最終事件有待選項時仍禁止結束回合；選項完成後由玩家再結束回合。
- hook 不直接觸發新的待選事件。若要讓玩家處理結果，將下一回合適用的事件 id 排入既有 queue；最後插曲與精簡結果由遊戲畫面呈現。
- 最後一回合的 endTurn 不排入終局後才需選擇的事件；機械結果不依賴下一個不存在的回合。
- 放棄一局沿用現有 abandon 語意，不執行 finalize，也不發放完成一局的獎勵。
- 若 hook/validator 拋錯，還原整次 dispatch 的輸入 session/progress，回傳新增的 `mechanics_failed` typed error，含 module_id、stage 與簡短 reason；不提交消耗、RNG 推進或半份結果。
- hook 不能改 universe identity、current_turn、玩家選擇紀錄、active protagonist 或任意其他遊戲的 progress；引擎在提交前驗證 identity/lifecycle 不變量。

## 5.1 短回合接法

主卡沿用 select_choice 與 custom effects，遊戲狀態記錄本週主選擇已完成；endTurn 拒絕未選就跳週。主卡完成後進入 end_turn，模組更新局勢、選定並套用一張插曲，將 id 與短結果存入 weekly_summary。

遊戲殼先呈現剛結束週的插曲，再顯示下一週主卡；最後週也先呈現插曲再顯示開票。呈現游標納入保存，render／下一步按鈕只讀既有結果，不重新抽樣或套用效果。

插曲的可執行設定放 mechanics.config，文案可引用 content event id；插曲本身不能再成為自然掃描候選。以 fixture 驗證 turn-start／choice／action 不額外抽卡。同週重複操作不產生第二張插曲。沒有第二次主決策或必要破案步驟。

這由遊戲殼與規則組合完成，不在通用引擎硬寫 candidate_city。既有 VN 維持原流程。

## 5.2 明確數值與效果預覽

遊戲層提供同一個純函式 resolveDecisionEffects，輸入當前狀態、選項效果與適用修飾，輸出有效成本、能力值變化與狀態變化。短卡預覽與既有 custom effect 提交共用它，不另寫一套顯示公式。

修飾先固定加減、再倍率、最後四捨五入與上限；成本與收益分開處理。先驗證修飾後成本才提交，成本不足不部分更新。有限已知效果類型足夠，不在引擎建立任意遊戲 DSL。

遊戲狀態保存道具修飾、狀態剩餘週數／次數與已結算效果；每週及最後投票都只讀提交後資料。四個能力值、投票權重與敘事情境留在遊戲層。僅換文案而不改 effects／tags，結果必須不變；用此測試確認機制沒有依賴新聞 id 或作者指定勝者。

## 6. 亂數、版本與保存

引擎保留內部 seed 與 `rng_state`；candidate_city 不提供玩家 seed 分享。遊戲規則的亂數只透過既有 `nextRng` 推進並回存 RNG state。禁止 `Math.random()`、時間與網路輸入。predicate、score、UI render 只讀資料。

可重現條件為：同引擎版本、同內容 hash、同 mechanics id/version、同初始 progress、同 seed、同 intents。改變規則程式必須更新 module_version。此版本政策並非程式碼 hash；第一版不增加任意外掛程式的 hash 系統。

目前 Web 沒有真正存檔，需新增 `src/web/save.ts`：

- 單一當前局 autosave；另保存每個 universe 的 PlayerProgress。
- 每次成功 dispatch 後保存完整 session、progress、內容 hash、引擎 package version 與 mechanics id/version；失敗 dispatch 不寫入。
- storage key 按 universe id 區隔；只有一個 app domain 下的一份當前局，不建立多槽回溯。
- `startNewRun`、`returnToMainMenu` 及正常終局亦經同一保存流程。
- 載入時驗證 envelope、session/progress 與遊戲 state；不同內容／引擎／模組版本禁止默默 resume 或重算。先顯示不相容原因並保留原始存檔，不自動刪除或覆寫。
- 沒有 mechanics 的舊 universe 使用同一保存層，不要求新增 mechanics 宣告。
- 儲存空間不足時，局仍留在記憶體並明確提示未保存；不能顯示已保存。
- 機械局勢與結果隨 session 保存；不在 UI 另存一份候選人世界狀態。

這是第一次加入 Web 存檔，不宣稱已經存在一套可升級的公開舊存檔。第一版不做通用 migration registry，之後有真實版本變更再加定向 migration。

## 7. 遊戲模組如何進入 runner

### Web

遊戲專案將來建立自己的 `app/main.tsx`，靜態 import `mechanics/index.ts` 並傳給 rolivino App/useEngine 的可選 runtime 參數。既有引擎入口不傳參數，保留原行為。不同 runner 共用同一份遊戲規則。

`candidate_city/app/server.ts` 以 Bun HTML imports 編譯遊戲入口。引擎 server 提取 `createUniverseRequestHandler(contentRoot)`，接受已打包的內容根目錄；既有 `handleRequest` 維持預設 content root，既有 `bun run dev` 繼續可用。遊戲 host 使用自己的 HTML 與同一套 API/asset handler。

`pack:universe` 只打包內容與資產；它不編譯或執行 mechanics。發佈時同時包含遊戲 app bundle 與對應打包內容，不能只把 JSON 複製到引擎就宣稱可遊玩。未註冊的 required module 在進入 universe 時回報不支援，不退回隨意猜測的結局。

### CLI

`src/cli/play.ts` 提取 `playContent(contentDir, runtime)` 入口，保留現有 `import.meta.main` 行為。遊戲 `app/cli.ts` 靜態 import 自己的規則後呼叫；不增加讓內容檔指定任意 import path 的功能。CLI 與 Web availability、ending 判斷都取得同一份 custom registries。

### UI extension

App runtime 提供可選 `renderInRun`、`renderRunResult`，分別取代 in-run 與結果主內容；未提供時沿用原 VN 畫面。前者呈現短卡，後者呈現精簡報告與分享，不強制附上人格分數或教學回顧。前端 availability evaluators 及資源 derivation 的 context 也要沿用 runner 的 registries，避免 reducer 可執行但 UI 或資源查詢先拋錯。具體 slot props 見修改計畫。

RuntimeRegistries 另有 `starterItemIds?: readonly string[]`：遊戲明確指定起始可用道具，空陣列表示沒有；省略時保留目前 demo 的首件 loadout 解鎖行為。初始化只加入存在的 loadout ids、不移除已有解鎖，也不因重開反覆套用道具效果。Web 與 CLI 共同使用此規則。

## 8. Pass code 的邊界

已確認：報告中的道具可由接收者永久解鎖。報告／pass code 只含格式版本、劇本／內容版本、角色、難度、結果摘要與道具 id；不含 seed、RNG、完整 intents 或 session。

解鎖驗證已知道具與 loadout 種類，不以本局槽數限制收藏；下一局帶入才套用難度槽數。新增純函式 grantLoadoutItems(progress, itemIds, content)，由進度更新及保存 API 呼叫；不改接收者正在玩的 run，重複領取不疊加。

candidate_city 先使用單一 universe，config.scenarios 依 scenario_id 區分劇本，道具庫共用。不建立任意 universe 交易平台。報告入口由遊戲專案提供，靜態 URL fragment／pass code 即可；不做帳號、付費或單次兌換憑證。

## 9. 相容性與驗收

1. 沒有 mechanics 的 micro universe 與 isekai_test 行為不變；原 tests 通過。
2. initialize 在第一個 custom loadout effect 前執行；state 可供事件與 action effects 使用。
3. 每個 end_turn 更新一次，最後回合先更新再 finalize，之後 predicates 決定結局。
4. pending event、abandon、錯誤及終局重複操作不會額外開票或發獎。
5. 未註冊／不匹配模組阻止開局與 resume；測試涵蓋 CLI 及 Web 接線。
6. 完整 session/progress 序列化往返保留專屬資料與 RNG；相同初始輸入重播一致。
7. custom predicates 的畫面判斷與 reducer 判斷一致；missing handler 有可讀錯誤。
8. outcome/report render 不抽亂數、不改 state；反覆切換畫面不改結果。

## 10. 對外驗收與內部決策

使用者已將技術方式交給實作者，不再請使用者選 hook 名稱與 App 組織。對外驗收：短回合可玩、2／3／6 人劇本可重用、民調與結果可自訂、保存正確、分享能永久解鎖道具且不帶 seed。

機構效應、六都人物、跨境壓力與短卡留在遊戲層。玩家端不增加教學回顧、必要查案或反思問卷。

下一份文件：[修改計畫](game_mechanics_extension_plan.md)。

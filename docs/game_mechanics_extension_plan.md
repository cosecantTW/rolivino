# 遊戲自訂模擬規則：修改計畫

> 給實作者：review 通過後，可使用 `superpowers:executing-plans` 逐項實作；若使用者選擇委派，再使用 `superpowers:subagent-driven-development`。本文件不代表已獲准實作。

**目標：** 讓遊戲提供自己的局勢狀態、回合模擬與結算，同時保留原 universe 行為。

**架構：** 可選的 mechanics module 由遊戲 runner 靜態註冊。資料隨 RunState 保存，lifecycle 由 reducer 控制，內容 JSON 不包含可執行程式。

**技術：** 既有 Bun、TypeScript、React、Zod、Biome；本期不增加 runtime dependencies。

**設計依據：** [game_mechanics_extension_design.md](game_mechanics_extension_design.md)。更新：2026-10-17。狀態：未執行的技術提案。遊戲規則、事件與報告頁留在遊戲專案；通用解鎖／保存 API 屬於此計畫。使用者不需選內部架構。

## 共通限制

- 引擎不出現選民、媒體或國家專屬的規則；題材規則放在遊戲專案。
- 未選用 mechanics 的 universe 不必修改內容；既有 Web/CLI 啟動指令繼續可用。
- hook 純函式、不做 I/O；RNG 只透過 RunState 推進。
- 舊工作目錄已有使用者修改；實作前記錄 `git status --short`，只 stage 本任務檔案。
- 每個完成單位跑相關 tests、typecheck 與唯讀 lint，再 commit；不執行會改寫鄰近檔案的整體格式化。
- 所有文字文件使用台灣繁體中文；程式 identifier/comment 使用 English。

## Review 重點及測試歸屬

| 容易漏掉的情況 | 預期 | 任務 |
|---|---|---|
| 最後回合已有待選事件 | 不扣資源、不更新局勢、不開票 | 2 |
| hook 在 RNG/資源更新後拋錯 | 整次 dispatch 回復輸入，progress 不半更新 | 2 |
| UI condition 要求 custom predicate | UI 與 reducer 使用同一 registry | 3 |
| JSON 往返後規則或內容版本不同 | 保留存檔，阻止無提示 resume | 4 |
| 配對 app bundle 沒有 required module | CLI/Web 回報不支援，沒有錯誤 fallback 勝敗 | 3、5 |

## 任務 1：型別、schema 與 mechanics 邊界

**檔案：** 新增 `src/types/mechanics.ts`、`src/engine/mechanics.ts`、`test/mechanics.test.ts`；修改 `src/types/universe.ts`、`src/types/runstate.ts`、`src/types/intent.ts`、`src/types/progress.ts`、`src/schemas/index.ts`、`src/index.ts`。

**介面：** 使用設計文件的 JsonValue、MechanicsDeclaration/State/Input/Output/Module；新增 `resolveMechanicsModule(ctx: ReducerContext): MechanicsModule | undefined`。未宣告回傳 undefined；已宣告但未註冊、id/version 不匹配或 config 不合法時回報 `mechanics_failed`。stage 值為 `resolve`、`initialize`、`end_turn`、`finalize`、`validate`。

- [ ] 以既有 micro fixture 建立測試：未宣告 mechanics 可載入，合法宣告原樣保留，config 中非有限數字與不可序列化資料拒絕。
- [ ] 測試 required module 未註冊、錯誤版本與錯誤 config；範例 fake module 使用 `test_counter`，不得包含選戰規則。
- [ ] 先跑 `bun test test/mechanics.test.ts`，確認因新合約尚未存在而失敗。
- [ ] 加入 optional schemas 與 module resolver；以 recursive JSON schema 限制資料，不依賴 Zod 靜默移除未知欄位。
- [ ] 驗證 `bun test test/mechanics.test.ts`、`bun run typecheck`，以 `bunx biome check` 檢查本任務 src/test 檔案；只提交通過檢查的修改。

## 任務 2：reducer lifecycle 與原子失敗

**檔案：** 修改 `src/engine/reducer.ts`、`src/engine/mechanics.ts`；新增 `test/mechanics_lifecycle.test.ts`。避免重構不相關 dispatch 分支。

**介面：** `initialize`、`endTurn`、`finalize` 消耗 MechanicsInput，回傳 MechanicsOutput；`run.mechanics.result` 供既有 ending predicates 讀取。

測試核心案例（利用既有 fixture helper 建立三回合 session，不建立另一套 engine）：

```ts
// The fake module records the completed turns and finalization count.
expect(ended.run.mechanics?.data).toEqual({ completed: [1, 2, 3] });
expect(ended.run.mechanics?.result).toEqual({ finalizations: 1 });
expect(ended.ending_id).toBe('ending_counter_complete');
expect(inputSession).toEqual(inputSessionBeforeDispatch);
```

- [ ] 寫 initialize-before-loadout、最後回合次序、pending-event 拒絕、abandon 不 finalize 的測試。
- [ ] 短回合 fixture 驗證：先完成主選擇、每週插曲恰一次、自動掃描不額外抽、最後插曲先呈現再顯示已開票結果。resume 保留週摘要與呈現游標，不重複結算。
- [ ] 寫「endTurn 改 RNG 後拋錯」與「finalize 拋錯」案例，assert error、session 與 progress 等於 dispatch 前的輸入。
- [ ] 用深層凍結的 session/progress 執行 fake module，並測試惡意修改 current_turn/identity 被拒絕。
- [ ] 跑 `bun test test/mechanics_lifecycle.test.ts`，確認缺少 hook 的失敗。
- [ ] 按設計的初始化與 end_turn 次序插入 calls；錯誤集中轉為 typed failure，提交前驗證 state，finalize 後才建立 ending context。測試 hook 變化解鎖成就，以及 finalize 結果可用於終局成就。
- [ ] 測試第二次 end_turn 對 run_ended 不開票；terminal state 讀取、render 不重新 finalize。
- [ ] 跑 targeted tests、既有 `test/reducer.test.ts`、`test/forced_events.test.ts`、`test/end_turn_conversions.test.ts` 及 typecheck/lint，通過後 commit。

## 任務 3：runner 接線與唯讀呈現位置

**檔案：** 修改 `src/web/state.ts`、`src/web/app.tsx`、`src/web/components/InRunShell.tsx`、`src/web/components/RunEndScreen.tsx`、`src/web/components/inRun/actionAvailability.ts`、`src/web/components/inRun/ActionPanel.tsx`、`src/web/components/inRun/LocationView.tsx`、`src/web/components/inRun/TravelList.tsx`、`src/web/components/inRun/CompanionPicker.tsx`、`src/engine/resource.ts`、`src/cli/play.ts`、`src/engine/content_lint.ts`；新增 `src/engine/progress.ts`、`src/types/runtime.ts`、`src/web/runtime.ts`、`test/runtime_registration.test.ts`、`test/progress.test.ts`。實作前以 rg 盤點所有 evaluateCondition 呼叫，只修改需要注入 registry 的位置。

**介面提案：**

```ts
interface RuntimeRegistries {
  starterItemIds?: readonly string[];
  mechanicsModules?: ReducerContext['mechanicsModules'];
  customPredicates?: ReducerContext['customPredicates'];
  customEffects?: ReducerContext['customEffects'];
  customScoreHandlers?: ReducerContext['customScoreHandlers'];
}

interface RunViewProps {
  bundle: UniverseBundle;
  run: RunState;
  progress: PlayerProgress;
}

interface InRunViewProps extends RunViewProps {
  session: Extract<SessionState, { kind: 'in_run' }>;
  dispatch: (intent: Intent) => ReducerResult;
}

interface AppRuntime extends RuntimeRegistries {
  renderInRun?: (props: InRunViewProps) => ReactNode;
  renderRunResult?: (props: RunViewProps) => ReactNode;
}
```

`ReactNode`、UniverseBundle 與所有既有型別須由所屬模組 import。React 型別放在 src/web/runtime.ts，RuntimeRegistries 放在 src/types/runtime.ts 且不依賴 React。`App({ runtime?: AppRuntime })`、`useEngine(bundle, runtime?)` 使用相同注入資料；`playContent(contentDir: string, runtime?: RuntimeRegistries): Promise<void>` 為 CLI 可呼叫入口。

- [ ] 寫 fake custom predicate 控制 action availability 的案例，assert UI evaluator 與 reducer 判斷一致。
- [ ] 測試 runner 缺少 declared module 在開局前得到可讀錯誤，而不是玩到最後才 fallback。
- [ ] 跑 registration tests，確認缺省 context 未接線的失敗。
- [ ] 加入 `starterItemIds`：candidate_city 提供訪談筆記本 id；省略時保留目前 demo 的首件 loadout 行為，空陣列不解鎖任何道具。檢查 id 存在且種類是 loadout，只補入未解鎖項，不以 universe id 寫死。測試重新初始化不重複發放。
- [ ] Web/CLI 統一 buildContext 和唯讀 ConditionContext 取得的 registries；lint 能在 runner 提供 runtime 時檢查 required handlers，純內容 lint 仍可提示需註冊。
- [ ] `effectiveMax`、`effectivePerTurn`、`clampResource` 增加最後一個 optional `customPredicates` 參數；既有呼叫不需改，但 engine/Web/CLI 使用 runtime 的路徑傳入同一 registry。測試 passive activation 的 custom predicate 影響資源查詢且不拋錯。
- [ ] renderInRun 存在時使用短卡殼，未提供時沿用 InRunShell；renderRunResult 存在時取代預設結果主內容，不額外附上人格評分或教學回顧。結果 render 不抽亂數。
- [ ] 新增 grantLoadoutItems(progress: PlayerProgress, itemIds: readonly string[], content: ContentLibrary): PlayerProgress；全批先驗證已知 loadout，再用 Set 合併。UseEngine 提供 unlockItems(itemIds: readonly string[]): void 更新 progress 並經保存路徑寫入，session 不變。測試無效批次不部分解鎖、重複領取不堆疊、零槽仍可收藏。
- [ ] 保留既有 CLI 命令，將互動主程序放入 `playContent`，由 `import.meta.main` 啟動，讓遊戲可使用靜態 runner。
- [ ] 跑 targeted tests、typecheck、改動檔案 lint；人工確認無 runtime 的 Web/CLI 仍開局。完成後 commit。

### 遊戲層數值 resolver 的整合驗收

本實作不把曝光／信任／組織／熱度寫進引擎。candidate_city 負責 resolveDecisionEffects 與投票模型，engine custom effect 執行其結果，短卡使用同一函式預覽。

- [ ] 以 fake effect 驗證 preview 與提交的差值一致，包含 cap、成本減免、倍率與單次防護狀態。
- [ ] 測試修飾後可支付但原始成本較高的情況，不能先以原始成本錯誤拒絕。
- [ ] 測試同一 effects／tags 換不同標題／情境，state 與最終結果相同。
- [ ] 測試最後週仍套用插曲、持續效果與狀態後才 finalize；讀檔不重複套用。

## 任務 4：真正的 autosave 與版本檢查

**檔案：** 新增 `src/web/save.ts`、`test/save.test.ts`；修改 `src/web/state.ts`、`src/schemas/index.ts`、`src/types/progress.ts`。檔名是新設計，不是既有存檔模組。

**介面：**

```ts
interface SaveEnvelope {
  save_version: 1;
  engine_version: string;
  universe_id: string;
  content_snapshot_hash: string;
  mechanics?: { module_id: string; module_version: string };
  session: SessionState;
  progress: PlayerProgress;
  presentation?: { week: number; screen: 'decision' | 'incident' | 'result' };
}
```

提供 `encodeSave(envelope: SaveEnvelope): string`、`decodeSave(text: string, bundle: UniverseBundle, runtime?: RuntimeRegistries): SaveEnvelope`。decode 使用 package.json 的 engine_version 驗證，不接收不可信的 expected version。

保存介面為 `saveCurrentRun(storage: Storage, envelope: SaveEnvelope): void`、`loadCurrentRun(storage: Storage, bundle: UniverseBundle, runtime?: RuntimeRegistries): SaveEnvelope | undefined`；無存檔回傳 undefined，不相容或無效存檔拋出帶 reason 的 `SaveError`，state.ts 顯示錯誤並保留原文。另有 `saveProgress(storage: Storage, universeId: string, progress: PlayerProgress): void`、`loadProgress(storage: Storage, universeId: string): PlayerProgress | undefined`，獨立保存已解鎖資料。所有 keys 包含 universe id，Web 僅透過此模組存取 storage。

- [ ] 寫完整 JSON 往返、無 mechanics 的局、pending event、已終局的局、損壞 JSON、版本不相容案例。
- [ ] 在 fake Storage 寫 quota failure，assert 原始存檔未刪除、UI 能顯示未保存；不把儲存失敗當作遊戲操作失敗。
- [ ] 跑 `bun test test/save.test.ts`，確認新存檔介面缺失的失敗。
- [ ] 加 envelope/session/progress validation；module.validateState 檢查遊戲資料，content hash 與所有版本比較通過才 resume。
- [ ] 以單一成功 dispatch 提交路徑保存，涵蓋開局、選項、行動、移動、終局、放棄與返回主選單。error 不寫入。unlockItems 同步保存獨立 progress 與當前 envelope 的 progress，不改 run；更新呈現游標不重新執行規則。
- [ ] 原始存檔不相容時先停在說明畫面，只有玩家明確選擇重開才覆寫；不暗中清掉已取得的 progress。
- [ ] 跑 save/registration/lifecycle tests、typecheck、lint；手動重新整理正在選擇的事件與已開票畫面，確認無重複效果。完成後 commit。

## 任務 5：遊戲 host 與打包邊界

**檔案：** 修改 `src/web/server.ts`；新增 `test/game_host.test.ts`；必要時修改 `test/web_server.test.ts`。遊戲的 `app/server.ts`、`app/main.tsx`、`app/cli.ts` 由 candidate_city 後續計畫建立，不放入引擎 repo。

**介面：** `createUniverseRequestHandler(contentRoot: string): (req: Request) => Promise<Response>`。它提供既有 API 與資產 routes；HTML 入口仍由各 app 的 Bun.serve routes 指定。`handleRequest` 使用引擎既有 root 建立，保留既有 exports 與測試。

- [ ] 以 temporary content root 測試 API 只讀指定根目錄、仍拒絕路徑跳脫，舊 handleRequest 行為不變。
- [ ] 測試 content 宣告 required module 時由 app runtime 決定支援；JSON pack 不執行或複製 TypeScript。
- [ ] 跑 host tests，確認固定 root 尚不可配置的失敗。
- [ ] 提取 request handler factory，只調整 root 綁定；不重寫現有 API、資產路徑檢查與 MIME 表。
- [ ] 用 fake game 靜態 module 做 CLI/Web smoke，檢查不是只 pack 成功就算完成。
- [ ] 跑 `bun test test/game_host.test.ts test/web_server.test.ts test/pack_universe.test.ts`、typecheck 與 lint；完成後 commit。

## 任務 6：整合回歸與合約更新

**檔案：** 更新 `docs/runtime_flow.md`、`docs/engine_design.md`、`docs/TODOS.md`、`README.md`；新增 `test/mechanics_replay.test.ts`。本次草案不先改 canonical 文件。

- [ ] 建立三回合 counter fixture，固定 initial progress/seed/intents，重播兩次 assert 完整 session/progress 深層相等。
- [ ] 規則版號、內容 hash 變更時 assert resume 拒絕；no-module fixtures 仍通過。
- [ ] 把實際合約、保存限制、遊戲 host 啟動方式寫回 canonical 文件，移除本次需求相關的過時宣稱，保留無關 roadmap。
- [ ] 在 rolivino 執行 `bun run typecheck`、`bun test`，唯讀 lint 使用 `bunx biome check src/ test/`；遇到既有失敗先分辨與本次變更的關係，不自動修相鄰程式。
- [ ] 對 `test/fixtures/micro_universe` 與 `../isekai_test/content` 分別執行 `bun run lint:content -- <path>`。基線資產／內容問題單獨記錄，不視為本計畫授權修寫所有劇本。
- [ ] 確認 diff 中無 game-specific algorithm，提交本次合約與 tests。

## 交付順序

核心合約與 lifecycle（1–2）→ runner/保存/host（3–5）→ 整合（6）。核心驗收使用 counter fixture；不等選戰平衡完成才驗收引擎。第一個可玩 candidate_city 必須等 1–6 及遊戲自己的模型、短卡、民調、精簡報告與道具分享接線完成。

使用者主要 review 遊戲與劇本，實作者負責技術邊界與次序；開工時再將各任務展開到可直接執行的測試與實作步驟。這份文件不宣稱所有函式已存在，也不把遊戲係數未定當成引擎無法開工。

# Codex Review 03 — Response & Conclusions

回應 `codex_review_03.md`（NotebookLM_research.md 的 follow-up review）。

---

## TL;DR

Codex Review 03 是非常 high-quality 的 research-pressure-test。對齊狀態：

- **P0 全部已在 Phase D 完成**（ReducerResult、initial_rng_seed、forced abandon-on-pause、companion context、time_slots 移除、PassiveEffect）
- **P1 本次處理**（alt text 欄位、asset_pipeline.md、accessibility_primitives.md、Event-as-Storylet 文件、Pre-action randomness 規則）
- **P2 延後**（CausalityNote、Dynamic Casting、DSL、Alibi generation）— 加入 v1.5 backlog
- **NotebookLM 的「重做引擎」建議全 reject**（runtime LLM、rollback、Rust/Tauri 重寫、強制 .pak）— 與 ADR-001/003/005/007 一致

修完 P1 後架構鎖定。

---

## NotebookLM Research 立場分類

### 採納（authoring discipline）

- ✅ Modular storylet model = rolivino Event（已支援、補文件）
- ✅ Pearl & String pattern（Event = pearl, map+turn = string）
- ✅ Dynamic casting concept（v1.5 ADR）
- ✅ Pre-action luck > Post-action luck（content_authoring 加規則）
- ✅ Story sifting / Causality（CausalityNote v1.5）
- ✅ Asset 規範（自製 asset_pipeline.md，但**拒絕** mandatory .pak）
- ✅ Accessibility（自製 accessibility_primitives.md）
- ✅ Variable silos（temporary / game / system）—— rolivino 對應：UI state / RunState / PlayerProgress

### Adapt（dev-time only，**非** runtime）

- 🟡 Theme similarity filter → dev-time CLI（不在 runtime）
- 🟡 Alibi generation → dev-time AI pipeline（不在 runtime）
- 🟡 Authoring DSL → v1.5+，現先 JSON/YAML

### Reject（與既有 ADR 衝突）

- ❌ Runtime LLM API（vs ADR-003）
- ❌ Player rollback（vs ADR-001 + ADR-007）
- ❌ Rust/Tauri/Lua 重寫（vs ADR-005）
- ❌ Mandatory .pak packaging（Vite static build 已足夠）
- ❌ Wasm for "complex RNG"（Mulberry32 不會是 bottleneck，evidence-driven 才考慮）

---

## P0 對齊（已在 Phase D 完成）

| Codex 03 P0 | Phase D 完成位置 |
|---|---|
| ReducerResult / EngineError | `intent.ts` |
| Initial RNG seed | `runstate.ts` + `progress.ts` |
| Forced scan pause/resume rule | `runtime_flow.md`（abandon-on-pause）|
| Companion effect context | `runstate.ts` `current_action_companion_ids` |
| Remove time_slots from engine | `runtime_flow.md`（設定 noun 移除） |
| Passive item lint-restricted | `item.ts` `PassiveEffect` 子型別 |

---

## P1 本次處理

### 加 alt text 欄位

```typescript
// event.ts
Scene.portrait_alt?: LocalizedString;
Scene.background_alt?: LocalizedString;

// character.ts
Character.portrait_alts?: Record<string, LocalizedString>;

// location.ts
Location.background_alt?: LocalizedString;
```

### 新增文件

- `docs/asset_pipeline.md` — 影像 / 音訊格式、size budgets、CI 規則、build pipeline、source asset leak 檢查
- `docs/accessibility_primitives.md` — 引擎 / UI / 內容三層 accessibility 責任分工

### content_authoring.md 加 2 個 sections

- **Event = Storylet**：對應 NotebookLM 的 storylet 概念到 rolivino Event；列出弱 storylet 的 lint warnings；設計指引
- **Pre-action Randomness**：隨機性應 setting context（pre-act）而不是 hidden post-choice penalty

---

## P2 延後（v1.5 backlog）

### CausalityNote

```typescript
export interface CausalityNote {
  turn: number;
  source: { kind: 'action' | 'event' | 'choice' | 'effect'; id: string };
  tags: string[];
  refs?: Record<string, string>;
  summary?: LocalizedString;
}
RunState.causality_notes: CausalityNote[];

Effect = | ... | { kind: 'add_causality_note'; ... }
```

**v1 不做**——year-end ceremony 用 action_log + event_log naive 版本（top-N 按 relationship/skill delta 排序）即可。

**v1.5 加**——當 ceremony 需要更深 narrative explanation（「為什麼你和林同學變親近」這種因果敘述），加 CausalityNote。寫進 `recursive_college/docs/TODOS.md` v1.5 列表。

### Dynamic Casting (CastRole)

v1.5 ADR。設計位先預留：

```typescript
// 未來加進 event.ts:
export interface CastRole {
  role_id: string;       // 'mentor', 'rival', 'romance_interest', ...
  candidates?: Condition;
  score_formula?: { ... };
  exclude_tags?: string[];
}

Event.cast_roles?: CastRole[];
```

v1 內容仍 hardcode character_id，因為 Recursive College 主要 NPC 只 2 個。第二作（多 NPC）才有 dynamic casting 的真實需求。

### Authoring DSL

v1.5+ tooling。canonical schema 仍是 JSON/Zod。

### Theme similarity dev-time check

v1.5+ AI pipeline tool。寫進 TODOS。

### Alibi generation dev-time

v1.5+ AI pipeline tool（背景 NPC 細節描述生成器）。寫進 TODOS。

---

## Verdict

Codex 03 review 是教科書等級的「engine 拒絕被研究 doc 帶偏」的範例。它 push back NotebookLM 的:
- Runtime AI（會破壞 ADR-003 + 確定性）
- Stack rewrite（會把 rolivino 變不同產品）
- Mandatory packaging（過早優化）

但同時 accept:
- Storylet 概念（對齊現有 Event）
- Pre-action randomness（authoring discipline）
- Asset / accessibility（doc-only 補強）
- Dynamic casting / causality（v1.5 ADR）

**P1 修完後架構鎖定，可進 Phase E（agent 模式 hooks 文件化）+ Phase C（reducer 實作）。**

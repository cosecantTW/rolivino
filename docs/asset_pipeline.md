# rolivino — Asset Pipeline

引擎對視覺 / 音訊資產的格式 / 大小 / 部署規範。每個 universe 共用此規則。

---

## v1 政策（accept）

### 影像格式

| 用途 | 推薦格式 | 備案 |
|---|---|---|
| 角色立繪（透明） | **PNG** | WebP (lossy) for 大背景變體 |
| 場景背景 | **WebP** 或 **AVIF** | PNG fallback if browser support 不足 |
| UI icon / 章節圖示 | **SVG** > PNG | — |
| Map 節點圖（P5 風） | **SVG**（向量、scale-friendly） | — |
| 結算卡 export | **PNG**（社群分享 friendly） | — |

### 音訊格式（v1.5 才加，v1 無音）

| 用途 | 格式 |
|---|---|
| BGM loops | **OGG/Opus** |
| SFX | **OGG/Opus**（短 clip 可用 PNG-encoded base64 inline） |

### 禁止進 production build 的來源檔

CI / 釋出 script 必須過濾掉：
- `*.psd` / `*.tiff` / `*.kra` / `*.clip` — 美術原始檔
- `*.wav` / `*.flac` / `*.aif` — 未壓縮音訊
- `*.fbx` / `*.blend` — 3D source（rolivino 非 3D，但留規則）

`.gitignore` 規則 + CI workflow 中 grep 禁字尾擋。

---

## 大小預算

| 類別 | 單檔上限 | 全 universe 累計建議上限 |
|---|---|---|
| 角色立繪 | 200 KB | — |
| 場景背景 | 350 KB | — |
| Map node icon | 30 KB | — |
| UI icon / SVG | 10 KB | — |
| 全 content（圖 + 音）| — | 30 MB（initial download budget for VN web 經驗值） |

超過 → CI warn / block。Vite hashed asset 機制保 cache 友善。

---

## Asset path / referencing

Content JSON 只引用**相對路徑** root from `recursive_college/public/assets/`：

```jsonc
"portraits": {
  "neutral": "characters/chen/neutral.webp",
  "smile":   "characters/chen/smile.webp"
}
"background_image": "locations/library.webp"
```

實際路徑 = `recursive_college/public/assets/characters/chen/neutral.webp`。

引擎不解析 absolute path / external URL（避免 CDN dependency / CORS）。

---

## Content lint 規則

`bun run lint:content` 必須驗證：
- **Asset existence**：所有引用的 image / sound asset 存在於 `public/assets/`
- **Format match**：副檔名 ∈ {png, webp, avif, svg, ogg}
- **Size budget**：單檔超 budget → warn；累計超 build budget → error
- **Source asset leak**：source files（psd/tiff/wav 等）出現在 `public/` → error

未來可加 hash 一致性檢查（防 asset 改了但 reference 沒更新）。

---

## Build pipeline

v1 採 Vite static build：

```bash
bun run build
# Vite 自動 hash + code split + tree shake + asset optimize
```

不需自定 .pak / 自定 packer — Vite 已有 cache-friendly hashed assets。**未來** 如果 measured loading problem 才考慮 packer。

### CI Workflow

```yaml
- run: bun run lint:content     # asset existence + size + leak check
- run: bun run build            # Vite static build
- run: scripts/check_no_source_leak.sh  # production artifact 不含 .psd/.wav 等
- run: scripts/check_size_budget.sh     # production size cap
```

---

## AI 圖一致性 pipeline

詳見 `recursive_college/docs/VERTICAL_SLICE_PLAN.md` 的 LLM 提示部分。重點：

- **角色 reference sheet**：每角色 5+ portrait state，固定 seed + face lock + style anchor
- **場景 reference**：每場景 1-2 lighting variants（早午晚 / 室內外）
- **Style anchor 共享**：DESIGN.md 中的全域 prompt prefix 套到所有 image gen

每批 image gen 後做 face/scene similarity check，drift 過大 → 重 gen 或人工挑選。

---

## v2 才考慮的優化

不在 v1：
- `.pak` / 自定 packer
- WebAssembly 加速 image decode
- Service Worker 預快取
- Sprite atlasing（多 portrait merge）
- Audio sprite

實作前先 **measure**——VN 多數情況不會 hit 這些瓶頸。

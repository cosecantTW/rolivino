# rolivino — Image asset spec (v0)

This document is a stable contract for image asset shapes that the web client expects. It exists so a sister agent (e.g. codex) can generate placeholder / production artwork **before** the AI-image pipeline lands, and the resulting files drop into a packed universe without further plumbing.

The web client is responsible for resolution + aspect; the AI pipeline is responsible for style. This doc anchors the resolution / aspect / path conventions and gives ready-to-use prompt templates per category.

> Filenames here are the values the content JSON references. They live under `<source-content-dir>/...` and get copied into `content/<universe-id>/...` by `bun run pack:universe`. Paths are always relative to the universe content root.

---

## Global conventions

- **Color space:** sRGB. No HDR.
- **Format:** PNG (lossless) for portraits + icons; PNG or WebP for backgrounds.
- **Transparency:** Portraits and icons require alpha. Backgrounds opaque.
- **Filename:** lowercase + underscores; ASCII only. The content schema treats the path as opaque, but reproducibility wants stable filenames.
- **Style anchor:** Each universe should adopt one consistent illustration anchor (e.g. "shōjo manga 2020s", "soft watercolor", "anime cel-shaded"). The anchor is set per-universe and applied to all assets so they read as one production.
- **Subject framing:** Subjects facing camera, neutral mid-gaze unless otherwise specified. Avoid heavy props that conflict with future expression variants.
- **Negative prompt baseline:** `watermark, text overlay, signature, lowres, jpeg artifacts, distorted anatomy, extra fingers, blurry`.

---

## Asset categories

### 1. Location backgrounds — `background_image`

Used by `Location.background_image` and `Scene.background_override`. Rendered full-bleed under HUD/dialog.

| Aspect | Resolution (target) | Min acceptable | Notes |
|---|---|---|---|
| 16:9 | 1920 × 1080 | 1280 × 720 | Mobile/tablet/desktop. Web client uses `background-size: cover`. |

**Composition rules:**

- No subjects placed where the dialog box sits (lower 25% bottom-position, or right 30% right-position). Web client darkens this area but text overlays still need clear contrast.
- Top-left ~20% holds the info plate (day / phase / location). Keep it quiet.
- Top-right corner holds a small system-menu button. Keep clear.
- Bottom-left holds the resource + portrait panel; bottom-right holds the action panel + end-turn button. Leave these zones uncluttered (roughly the bottom 18% on either side).
- **Draw exits diegetically** at the `Location.connections[].button_position` coordinates. The web client paints a pulsing hotspot at each position; if the underlying art has a door / arch / road / staircase at the same spot, the result reads as a real exit. Connection coords are part of the location's content JSON — fetch them before composing the prompt so the door ends up where the engine expects it.
- Time-of-day mood should be readable in 1 second.

**Prompt template (replace bracket text):**

```
[universe style anchor], establishing wide shot of [location description], [time of day], [weather / mood],
no characters in foreground, no text, cinematic depth of field, painterly background,
16:9 composition with empty negative space in lower 25%, sRGB.
```

Example for `content/micro/park.png`:

> Cosy student-friendly anime aesthetic, establishing wide shot of a small university park with sakura trees, late afternoon, warm golden hour light, no characters in foreground, no text, cinematic depth of field, painterly background, 16:9 composition with empty negative space in lower 25%, sRGB.

### 2. Character portraits — `Character.portraits[state]`

Used by `PortraitLayer` for the active speaker. Each Character declares a `portraits` map keyed by state (`neutral`, `smile`, `shocked`, etc.). `neutral` is required (lint enforced).

| Aspect | Resolution | Min acceptable | Notes |
|---|---|---|---|
| 2:3 | 800 × 1200 (portrait) | 600 × 900 | Half-body or chest-up. Web client scales by `--rolivino-portrait-scale`. |

**Composition rules:**

- Transparent background, character isolated.
- Centered horizontally, anchored bottom — feet may be cropped; head must clear top.
- Eye line at ~25% from top so HUD/dialog at top/bottom don't crop the face.
- States share lighting + outfit + framing; only expression + body language vary. Use ControlNet / IPAdapter / pose ref to lock identity across states once the pipeline lands.

**Prompt template:**

```
[universe style anchor], single character portrait of [name + brief description], expression: [state name + nuance],
transparent background, 2:3 vertical composition, half-body framing, eye line at upper third,
consistent lighting from [direction], same outfit + hair across variants, sRGB.
```

Required states (universe-wide minimum):

- `neutral` — calm, neutral mouth, eyes open

Recommended additional states:

- `smile`, `serious`, `surprised`, `troubled`, `flirty` (per character / per universe needs).

### 3. Item icons — `Item.icon`

Used in Codex / inventory / shop listings.

| Aspect | Resolution | Min acceptable | Notes |
|---|---|---|---|
| 1:1 | 512 × 512 | 256 × 256 | Transparent background. |

**Prompt template:**

```
[universe style anchor], icon of [item name + brief function],
transparent background, isolated object, soft drop shadow, centered, 1:1 composition,
no text, no border, no UI frame, sRGB.
```

### 4. Achievement icons — `Achievement.icon`

Same resolution + aspect as item icons. Style nudge:

```
... [achievement name], badge-shaped silhouette, slight inner glow, metallic accent appropriate to tier
([bronze | silver | gold] when applicable), no text, sRGB.
```

### 5. Universe / picker thumbnail — `manifest` cover (planned)

Not yet wired into the schema; reserved for v1.1. When added, expected: 1280 × 720 (16:9), one image per universe shown on the picker card. Compose at the "title screen" beat with title space at top.

---

## Output paths cheat sheet

Source paths the content JSON should reference. Examples shown for a hypothetical universe `demo`:

```
demo/
  universe.json
  characters/                   # JSON
  locations/                    # JSON
  ...
  assets/
    backgrounds/                # 16:9 PNG/WebP
      park.png
      library.png
    portraits/
      hero/
        neutral.png
        smile.png
        focused.png
      sage/
        neutral.png
    icons/
      items/
        lucky_coin.png
      achievements/
        first_step.png
```

Content JSON examples:

```jsonc
// locations/park.json
{ "background_image": "assets/backgrounds/park.png", ... }

// characters/hero.json
{
  "portraits": {
    "neutral": "assets/portraits/hero/neutral.png",
    "smile":   "assets/portraits/hero/smile.png"
  },
  "portrait_alts": {
    "neutral": "Hero looks at the camera calmly.",
    "smile":   "Hero is smiling brightly."
  }
}

// items/lucky_coin.json
{ "icon": "assets/icons/items/lucky_coin.png", ... }
```

`portrait_alts` is consumed by accessibility tooling and should describe the visible expression / pose, **not** repeat the character name. Match the language to the universe's `default_locale`; provide a `LocalizedString` if multi-locale alt text matters.

---

## Pre-flight checklist for codex (or any image generator)

When asked to produce a batch:

1. Confirm which **universe** the assets belong to and read its style anchor (in this doc or the universe's design notes).
2. For each requested asset, look up the **category** above for resolution + aspect.
3. Use the matching **prompt template**; do not invent layouts that conflict with the composition rules (negative space, dialog-box safe area, etc.).
4. Output one file per asset at the destination path the content JSON expects.
5. Apply the global negative-prompt baseline.
6. Note any deviations (e.g. an unusual portrait state) in a commit message so future regenerations stay consistent.

When in doubt, prefer **lower-bound resolution** for faster iteration; an upgrade pass at higher resolution can come once the style anchor is locked.

---

## Compression & file size

The first codex pass returned uncompressed PNGs around 2.5–3 MB each. That is unacceptable for shipping — a full universe (5 backgrounds + 16 portraits + 5 icons) would push the first-load payload past 60 MB. Compress every asset before committing.

### Target file sizes

| Category | Format | Target | Max | Rationale |
|---|---|---|---|---|
| Background | WebP q=82 | 300–500 KB | 800 KB | Full-bleed, must look clean at 1920×1080 |
| Portrait | WebP q=85 lossless-alpha | 200–400 KB | 600 KB | Alpha matters; subtle compression artefacts near hairline are very visible |
| Icon | WebP q=85 or PNG-8 | 30–80 KB | 150 KB | Small dimensions; many can stay PNG-8 with a tight palette |

### Conversion recipe

WebP supports alpha and is lossy-by-default. Recommended one-shot from PNG:

```bash
# backgrounds (no alpha): plain lossy
cwebp -q 82 -mt input.png -o output.webp

# portraits (alpha): lossy RGB + lossless alpha (default for -q ≥ 80 in libwebp ≥ 1.3)
cwebp -q 85 -alpha_q 100 -mt input.png -o output.webp

# icons: try lossy first; fall back to PNG-8 if artefacts show on flat colour
cwebp -q 85 -alpha_q 100 -mt input.png -o output.webp
```

`-mt` = multi-thread; speeds up batch runs. Add `-m 6` for the slowest (smallest) compression preset on final builds.

Sanity check after conversion:

- File size sits within the table above.
- Open the output side-by-side with the source at 100% zoom; alpha edges and skin tones should not show banding or chroma bleed.
- For backgrounds, check the dialog-safe area (bottom 25%) — JPEG/WebP block boundaries can produce visible squares against a dark gradient overlay.

### When to downsample before compressing

If the source render is significantly larger than the target resolution, downsample first using a high-quality filter (Lanczos / Mitchell). ImageMagick example:

```bash
magick input.png -filter Lanczos -resize 1920x1080 -strip resized.png
cwebp -q 82 resized.png -o output.webp
```

Downsampling is preferred over relying on WebP to compress oversized sources — the encoder spends bits on detail the browser will throw away during CSS `background-size: cover`.

### Path & content schema

Filename extension is just a hint; the content schema references the path as-is. Update content JSON to point at the `.webp` extension when you convert:

```jsonc
// before
{ "background_image": "assets/backgrounds/park.png" }
// after
{ "background_image": "assets/backgrounds/park.webp" }
```

The web server already serves WebP with the right MIME type (`image/webp`), so no server change is needed.

### v1 contract

- PNG accepted for first-pass iteration where compression is not yet wired into the AI pipeline.
- WebP required before shipping any universe to a player-facing build.
- A future `bun run optimize:assets` script will automate the PNG → WebP step and validate file-size budgets at pack time.

---

## Open questions / future work

- Animated portraits (Live2D / Spine) — out of scope for v1; flagged for v1.5+.
- BGM / SFX — separate `audio_spec.md` once the engine surfaces an audio Effect/Scene field.
- AI pipeline orchestration — moves into `prompts/image/` once Phase E (provider-agnostic image pipeline) lands; this doc becomes the input contract.

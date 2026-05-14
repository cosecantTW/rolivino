# rolivino

`rolivino` is a roguelike visual-novel engine. It lets a game project define a universe with JSON content files, then run that content through a shared engine, CLI player, and web UI.

The design goal is to combine:

- visual-novel storytelling: characters, events, scenes, choices, endings;
- roguelike replay structure: repeated runs, random events, cross-run achievements, unlockable items;
- data-driven authoring: game projects can live outside this engine repo and be packed into `content/<universe-id>/`.

## Repository Layout

- `src/types/` — public content and runtime type definitions.
- `src/engine/` — pure reducer, content loader, conditions, effects, achievements, endings.
- `src/cli/` — content linting, packing, and terminal play tools.
- `src/web/` — Bun-powered web UI and content API.
- `content/` — packed universes used by the web server.
- `docs/` — design notes, authoring guidance, asset specs, and review documents.

## Requirements

Use Bun for local development:

```bash
bun install
```

Common checks:

```bash
bun run typecheck
bun test
bun run lint:content -- content/<universe-id>
```

## Content Model

A source game project should contain a content root like:

```text
content/
  universe.json
  characters/
  locations/
  actions/
  events/
  items/
  achievements/
  endings/
  assets/
```

`universe.json` defines the global structure: turns, resources, skills, personality axes, themes, locales, and pre-run setup. The subdirectories define the actual playable material.

See `docs/content_authoring.md` before generating or editing story content. The engine only guarantees that valid content can run; the authoring guide explains how to make the content narratively useful.

## Packed Universes

The web UI does not read sibling game projects directly. It reads packed universes under:

```text
rolivino/content/<universe-id>/
```

Each packed universe includes a generated `manifest.json`. The manifest stores the universe id, version, supported locales, packed timestamp, and `content_snapshot_hash`.

## Pack A Universe

Use the packer from the engine repo:

```bash
bun run pack:universe <source-content-dir> \
  --version <version> \
  --author <author> \
  --default-locale zh-TW \
  --supported-locales zh-TW,en,ja
```

The packer will:

1. load and lint the source content;
2. compute a stable content hash;
3. copy JSON and assets into `content/<universe-id>/`;
4. write `content/<universe-id>/manifest.json`;
5. refuse unsafe output paths.

After packing, verify the packed result:

```bash
bun run lint:content -- content/<universe-id>
```

## Play In CLI

Run a packed universe:

```bash
bun run play -- content/<universe-id>
```

You can also play a source content directory directly while authoring:

```bash
bun run play -- ../<universe-id>/content
```

The CLI is useful for checking game flow, event triggers, choice availability, and ending resolution without the web UI.

## Run Web UI

Start the development server:

```bash
bun run dev
```

Then open:

```text
http://localhost:3000
```

The server scans `content/<id>/manifest.json` and lists available universes in the picker. If you repack a universe while the server is running, refresh the browser. If the old manifest still appears, restart the dev server.

Production-style local serving:

```bash
bun run serve
```

## Useful Commands

```bash
# Type-check engine and UI
bun run typecheck

# Run tests
bun test

# Lint and format source files
bun run lint
bun run format

# Lint content
bun run lint:content -- content/<universe-id>

# Pack source content into rolivino/content/<id>
bun run pack:universe ../<universe-id>/content --version 0.0.1 --author rolivino-team --default-locale zh-TW --supported-locales zh-TW,en,ja

# Play content in terminal
bun run play -- content/<universe-id>

# Start web UI
bun run dev
```

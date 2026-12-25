# AGENTS.md — Nyerast

## Overview
`nyerast` is a zero-dependency Node.js CLI and native **Model Context Protocol (MCP)** server for compiling academic manuscripts, theses, reports, and journal papers from Markdown to **PDF (Typst)** and **DOCX (Pandoc + OpenXML)**.

## Progressive Disclosure & AI Engineering Loop (AEL)
Read documents progressively to keep a single source of truth:
- **`AGENTS.md` *(this file)*** — repository map, core verification commands, and mandatory invariants.
- **`.ai-engineering-loop/` (AEL v4.4.3)** — canonical living context and engineering loop governance (`/ael`):
  - `.ai-engineering-loop/architecture.md` — system components and architecture boundaries.
  - `.ai-engineering-loop/conventions.md` — cross-language code standards and banned patterns.
  - `.ai-engineering-loop/verification.md` — test command catalog, AC binding, and fail-once policy.
  - `.ai-engineering-loop/glossary.md`, `lessons.md`, `adrs/` — domain glossary, lessons, and architecture decision records.
- **`STATUS.md`** *(optional, local-only via `.git/info/exclude`)* — recent session progress, active risks, and next milestones.

## Technology Stack
- **CLI & MCP Server**: Node.js 18+ (zero runtime npm dependencies; custom JSON-RPC 2.0 stdio server in `lib/mcp.js`).
- **Build & Orchestration Engine**: Pure Node.js modules (`lib/build.js`, `lib/preset.js`, `lib/clean.js`, `lib/view.js`, `lib/watch.js`).
- **Compilation Engines**: Pandoc 3.7+, Typst 0.14+ (0.15+ recommended), Lua (`templates/default/docx.lua`), and Python `xml.etree.ElementTree` OpenXML post-processors (`scripts/finalize-docx.py`, `scripts/docx-pagenum.py`).
- **Localization & Presets**: `locales/doc/{en,id}.yml` (`metadata.yml > preset > en`), `Document.{pdf,docx}` default outputs with validated `output_name`, and 18 presets (`presets/*.yml`).
- **Utilities**: Python 3 standard library (`scripts/*.py`) and Nix flake (`flake.nix`).

## Repository Map
- `bin/` — npm CLI entrypoints (`nyerast.js`, `mcp-server.js`).
- `lib/` — core zero-dependency Node.js modules (`build.js`, `preset.js`, `clean.js`, `view.js`, `watch.js`, `init.js`, `mcp.js`, `setup.js`, `sync-hosts.js`, `uninstall.js`).
- `scripts/` — Python utilities (doctor, stats, writing-pattern audit, DOI citation verification, `ElementTree` DOCX finalization, bundler, preset scanner/validator, and unit tests in `test_scripts.py`).
- `locales/doc/` — document localization bundles (`en.yml`, `id.yml`).
- `templates/default/` — canonical English document templates (`template.typ`, `docx.lua`, `reference.docx`, `metadata.yml`, `cover.md`, CSL styles, sample chapters).
- `presets/` — 5 global English + 13 Indonesian regional thesis/journal YAML presets (`docs/preset-sources.md` tracks sources and verification status).
- `examples/` — 3 Indonesian + 2 English sample projects compiled via `examples/build_examples.sh`.
- `completions/` — CLI shell completions (`nyerast.bash`, `nyerast.zsh`, `nyerast.fish`).
- `.agents/skills/nyerast/` — synchronized AI agent skill resources generated from canonical root files.

## Core Verification Commands
```sh
# Fast Python and Node.js unit tests (no Pandoc/Typst required)
python3 scripts/test_scripts.py
python3 scripts/validate-preset.py --all
node tests/test_engine.js

# Full Linux verification suite (recommended via Nix flake)
nix develop --command bash -lc './tests/test.sh && node tests/test_engine.js && node tests/test_mcp.js'

# Verify all 5 sample documents and npm package contents
nix develop --command bash -lc './examples/build_examples.sh'
npm pack --dry-run
```

## Mandatory Invariants
1. **Single Source of Truth**: Edit canonical root files (`lib/`, `scripts/`, `locales/`, `presets/`, `docs/`, `templates/default/`). Never edit generated copies in `.agents/skills/nyerast/` directly. After changes, synchronize with:
   ```sh
   node -e "require('./lib/sync-hosts').syncInternalResources(process.cwd())"
   ```
2. **Cross-Platform Parity**: Keep all orchestration inside zero-dependency Node.js modules (`lib/*.js`) so Linux, macOS, and Windows execute identical build, preset, clean, view, and watch pipelines.
3. **Zero Runtime Dependencies**: Keep `package.json` free of external runtime dependencies; use Node.js and Python standard libraries only.
4. **MCP Security Boundaries**: Every MCP tool in `lib/mcp.js` must enforce `resolveWithinDirectory`, safe `output_name` validation, process timeouts, output size caps, and explicit `cwd: targetDir`.

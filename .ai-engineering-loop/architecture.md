# Project Architecture — Nyerast (`v0.1.0`)

## System Overview
**Nyerast** is a zero-dependency Node.js CLI and native **Model Context Protocol (MCP)** stdio server that compiles modular academic Markdown workspaces into publication-ready **PDF (Typst 0.15+)** and **Microsoft Word (Pandoc 3.7+ + Lua + ElementTree OpenXML DOCX)** across Linux, macOS, and Windows.

## Component Map & Boundaries
```text
CLI / MCP Entrypoints (thin dispatchers only)
  bin/nyerast.js              -> CLI command dispatcher
  bin/mcp-server.js           -> 3-line stdio MCP launcher
        |
        v
Core Zero-Dependency Node.js Orchestrators (lib/)
  lib/build.js                -> Settings resolution (metadata > preset > locale), temp-dir staging,
                                 PNG alpha flattening, Pandoc/Typst PDF & Pandoc/Python DOCX pipelines
  lib/init.js                 -> Thin workspace init, --eject-template, safe --force vs --overwrite-author-files,
                                 preset allowlist validation, EN/ID localized scaffold
  lib/preset.js               -> Preset list/show/apply/diff/validate/scan orchestration
  lib/mcp.js                  -> JSON-RPC 2.0 stdio server (9 nyerast_* tools, resources, prompts,
                                 resolveWithinDirectory path/symlink confinement, HTTPS-only Crossref)
  lib/sync-hosts.js           -> Single-source internal resource sync + multi-host AI config registration
                                 (read-only install safe, comment-preserving JSONC patching)
  lib/{clean,view,watch,setup,uninstall}.js -> Workspace lifecycle & host management
        |
        v
Python Standard-Library Utilities (scripts/)
  scripts/finalize-docx.py    -> xml.etree.ElementTree OOXML AST post-processor (margins, TOC, dual
                                 Roman/Arabic section numbering, ordinal Chapter 2 fallback, xmlns preservation)
  scripts/docx-pagenum.py     -> LibreOffice + single-pass pdftotext PAGEREF cache injector
  scripts/report-doctor.py    -> Non-mutating (no os.chdir) dependency, citation, image, anomaly & schema-key auditor
  scripts/verify-citations.py -> Crossref DOI verifier with polite pacing & user-cache directory
  scripts/audit-forensics.py  -> Deterministic writing-pattern heuristic analyzer (not an AI detector)
  scripts/{report-stats,bundle,ingest,scan-preset,validate-preset,output_name}.py
        |
        v
Canonical Content & Styling Assets (Single Source of Truth)
  locales/doc/{en,id}.yml     -> Document localization bundles (strict allowlist)
  presets/*.yml               -> 18 presets (5 global EN + 13 Indonesian regional ID)
  templates/default/          -> template.typ, docx.lua, reference.docx, apa.csl, ieee.csl, cover.md, metadata.yml
  docs/                       -> Authoring prompt (4-pass Humanizer), metadata.schema.json, reference docs
  .agents/skills/nyerast/     -> Generated mirror synced via lib/sync-hosts.js:syncInternalResources()
```

## Source-of-Truth & Parity Invariants
- **Single Source of Truth**: Never edit `.agents/skills/nyerast/` mirrors directly; edit canonical root files and run `syncInternalResources`.
- **Format Parity**: Both PDF (`template.typ`) and DOCX (`docx.lua` + `finalize-docx.py` + `docx-pagenum.py`) consume the same resolved locale (`metadata.yml > preset > en`), preset YAML, and `output_name` validation rules.
- **Output Isolation**: `lib/build.js` stages workspace inputs into a fresh OS temp directory and always cleans it up in `finally`.
- **Security Boundaries**: `lib/mcp.js` enforces `resolveWithinDirectory` (with per-segment symlink checks), safe `output_name` validation (parity between `lib/build.js` and `scripts/output_name.py`), HTTPS-only Crossref fetches with body/redirect caps, and subprocess timeouts + output caps.

## Evidence & Confidence
- Observed from: Direct source inspection across `bin/`, `lib/`, `scripts/`, `templates/default/`, `locales/`, `presets/`, `docs/`, and verified test suites (`scripts/test_scripts.py`, `tests/test_engine.js`, `tests/test_mcp.js`, `tests/test.sh`, `examples/build_examples.sh`).
- Confidence: HIGH

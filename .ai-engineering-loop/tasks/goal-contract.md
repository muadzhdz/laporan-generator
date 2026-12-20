# Goal Contract Draft

**Run:** `20261220T094022Z-b8851b62`  
**Revision:** 1  
**Status:** DRAFT — not frozen  
**Content hash:** `1dafea7ebfbb73162751a05dd26d3671d8eabecce90978c0443215e24109db68`

## Objective

Make nyerast init thin with --eject-template, deduplicate .agents/skills/nyerast resources, and translate Python CLI outputs and test.sh to English.

## Acceptance criteria and failure table

| AC | Required behavior | Evidence seam | Failure cases |
|---|---|---|---|
| AC-1 | nyerast init copies only author files by default, copies templates only with --eject-template, and thin projects compile to PDF and DOCX. | Passing output from node tests/test_engine.js and node tests/test_mcp.js verifying thin init file lists, --eject-template, and full PDF/DOCX build of a thin workspace. | Default nyerast init copies scripts/, presets/, template.typ, docx.lua, reference.docx, apa.csl, or ieee.csl; nyerast init --eject-template or nyerast_init with eject_template: true omits template.typ, docx.lua, or reference.docx; nyerast build or nyerast_build fails to compile PDF and DOCX from a thin-initialized workspace; nyerast init overwrites an existing workspace without --force |
| AC-2 | syncInternalResources removes duplicate resources/scripts and excludes test_scripts.py from .agents/skills/nyerast so npm pack stays slim with zero stale files. | Passing output from node tests/test_engine.js and npm pack --dry-run verifying zero resources/scripts or test_scripts.py entries under .agents/skills/nyerast. | .agents/skills/nyerast/resources/scripts still exists on disk or in npm pack --dry-run; .agents/skills/nyerast/scripts/test_scripts.py exists on disk or in npm pack --dry-run; syncInternalResources fails to remove stale files left in .agents/skills/nyerast/resources/scripts; lib/init.js or lib/build.js breaks when resolving resources after removing resources/scripts |
| AC-3 | All Python CLI utilities in scripts/ and test.sh emit English user-facing output while preserving JSON schemas, exit codes, and Indonesian prose audit dictionaries. | Passing output from python3 scripts/test_scripts.py and node tests/test_engine.js checking English output across doctor, stats, audit, verify-citations, bundle, scan-preset, validate-preset, and ingest. | report-doctor.py, report-stats.py, audit-forensics.py, verify-citations.py, bundle.py, scan-preset.py, validate-preset.py, or ingest.py prints Indonesian CLI banners or status messages; JSON output keys expected by MCP tools or unit tests break; audit-forensics.py loses detection of Indonesian cliché patterns in prose; test.sh contains Indonesian pass/fail messages or fails on English script output |
| AC-4 | The full Nix verification suite, sample document builds, and npm pack dry-run pass with zero regressions after thin init and slim skill sync. | Passing output from nix develop --command bash -lc './test.sh && node tests/test_engine.js && node tests/test_mcp.js && ./examples/build_examples.sh' and npm pack --dry-run. | test.sh reports any failing assertion; examples/build_examples.sh fails to build any of the three sample documents; npm pack --dry-run fails or packages duplicate .agents/skills/nyerast/resources/scripts files |

## Before Opening a Pull Request
This Pull Request targets bug fixes, features, academic presets, locales, or documentation improvements for `nyerast`. Do not open upstream PRs containing personal coursework or private thesis drafts from a fork.

## Summary of Changes
Describe what changed and why.

## Related Issue
Fixes #

## Contributor Verification Checklist
- [ ] Full local test suite passes (`./tests/test.sh`).
- [ ] Node.js engine and CLI tests pass (`node tests/test_engine.js`).
- [ ] Python unit tests and preset validator pass (`python3 scripts/test_scripts.py && python3 scripts/validate-preset.py --all`).
- [ ] MCP server integration tests pass (`node tests/test_mcp.js`).
- [ ] All 5 sample projects compile cleanly if templates, locales, or presets changed (`./examples/build_examples.sh`).
- [ ] If canonical files changed (`scripts/`, `locales/`, `presets/`, `docs/`, `templates/default/`), internal agent resources are synchronized (`node -e "require('./lib/sync-hosts').syncInternalResources(process.cwd())"`).
- [ ] Relevant documentation is updated where applicable.
- [ ] Changes preserve cross-platform parity across Linux, macOS, and Windows.

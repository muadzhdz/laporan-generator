# Contributing to Nyerast

Thank you for contributing to **Nyerast**. We welcome bug fixes, global or institutional presets, locale packs, documentation improvements, and compilation-engine enhancements.

---

## Quick Contribution Workflow

1. **Fork** the repository on GitHub and clone your fork locally:
   ```sh
   git clone https://github.com/<your-username>/laporan-generator.git
   cd laporan-generator
   ```
2. **Create a feature branch**:
   ```sh
   git checkout -b feat/your-feature-name
   ```
3. **Edit canonical source files only** (`lib/`, `bin/`, `scripts/`, `presets/`, `locales/`, `templates/default/`, `docs/`). Never edit generated mirrors inside `.agents/skills/nyerast/` directly.
4. **Synchronize internal agent resources** after modifying canonical docs, scripts, presets, locales, or templates:
   ```sh
   node -e "require('./lib/sync-hosts').syncInternalResources(process.cwd())"
   ```
5. **Run the verification suite** and confirm 100% pass before opening a Pull Request:
   ```sh
   python3 scripts/test_scripts.py
   python3 scripts/validate-preset.py --all
   node tests/test_engine.js
   nix develop --command bash -lc './test.sh && node tests/test_engine.js && node tests/test_mcp.js && ./examples/build_examples.sh'
   npm pack --dry-run
   ```
6. **Commit and open a Pull Request** targeting `main`. Do not include personal coursework or private thesis drafts in upstream PRs.

---

## Architectural Invariants (Mandatory)

Review [AGENTS.md](AGENTS.md) before modifying code:

1. **Single Source of Truth**: Keep canonical code, templates, locales, presets, and docs at root paths and mirror them with `syncInternalResources`.
2. **Zero Runtime Dependencies**: Keep `package.json` free of external runtime npm packages; rely strictly on Node.js 18+ and Python 3 standard libraries.
3. **Cross-Platform Parity**: Keep all build, preset, clean, view, and watch orchestration inside `lib/*.js` so Linux, macOS, and Windows execute identical pipelines.
4. **MCP Security Boundaries**: Every tool in `lib/mcp.js` must enforce `resolveWithinDirectory`, subprocess timeouts, output caps, safe `output_name` validation, and explicit `cwd`.
5. **OOXML AST Discipline**: Perform DOCX XML mutations in `scripts/finalize-docx.py` via `xml.etree.ElementTree` — never `re.sub` XML rewriting — preserving all root `xmlns:*` declarations and `mc:Ignorable`.

---

## Common Contribution Types

### 1. Adding or Auditing an Academic Preset
- Add `presets/<preset-id>.yml` following [docs/preset-schema.md](docs/preset-schema.md), setting `lang: "en"` or `lang: "id"` explicitly.
- Add the new preset ID to `docs/metadata.schema.json` (`properties.preset.enum`), [docs/preset-guide.md](docs/preset-guide.md), and [docs/preset-sources.md](docs/preset-sources.md).
- Cite the official guideline URL, academic unit scope, and verification date. Do not claim official endorsement without verifiable primary documentation.
- Validate with `python3 scripts/validate-preset.py --all` and add a regression test in `scripts/test_scripts.py`.

### 2. Adding a Document Locale (`locales/doc/<lang>.yml`)
- Copy `locales/doc/en.yml` to `locales/doc/<code>.yml`, translate all 18 label keys, register the code in `lib/build.js` allowlist + `docs/metadata.schema.json` + `scripts/validate-preset.py`, and add engine tests verifying PDF and DOCX output labels.

### 3. Improving Documentation & AI Authoring Rules
- Keep all canonical documentation in clear, concise, slop-free English (see [docs/prompt.md](docs/prompt.md)).
- Run `syncInternalResources` after editing any file under `docs/`.

---

## Verification Standards

All Pull Requests must satisfy the [Cross-Platform Testing Matrix](docs/testing-matrix.md):
- Linux full test suite (`./test.sh`), Python unit tests (`scripts/test_scripts.py`), Node engine tests (`tests/test_engine.js`), MCP integration tests (`tests/test_mcp.js`), and all 5 example builds (`examples/build_examples.sh`).
- Windows PowerShell parity job and macOS hosted runner job passing in GitHub Actions.

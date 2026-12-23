# Cross-Platform Verification Matrix

Before cutting a release or merging a PR to `main`, run the Linux verification suite, confirm Windows PowerShell parity, and confirm the macOS hosted runner passes in GitHub Actions. Record OS versions, toolchain versions (Node.js, Python, Pandoc, Typst), commands, and failure logs.

---

## 1. Linux (Recommended via Nix Flake)

```sh
# Fast unit checks (no Pandoc/Typst required)
python3 scripts/test_scripts.py
python3 scripts/validate-preset.py --all
node tests/test_engine.js

# Full verification suite (Pandoc, Typst, ImageMagick, LibreOffice, Poppler)
nix develop --command bash -lc './tests/test.sh && node tests/test_engine.js && node tests/test_mcp.js && ./examples/build_examples.sh'

# Inspect npm tarball contents
npm pack --dry-run
```

---

## 2. Windows (PowerShell 7 / Windows PowerShell 5.1)

Run from the repository root. If Pandoc/Typst/ImageMagick are missing, `scripts/setup-deps.ps1` installs portable or winget binaries:

```powershell
.\scripts\setup-deps.ps1 -Force
node --check bin/nyerast.js
node --check lib/build.js
node --check lib/preset.js
node --check lib/mcp.js
node tests/test_engine.js
python scripts/test_scripts.py
node bin/nyerast.js preset validate
if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw "Preset validation failed: $LASTEXITCODE" }

$project = Join-Path $env:TEMP ("nyerast-smoke-" + [guid]::NewGuid())
node bin/nyerast.js init $project --preset standard
if ($LASTEXITCODE -ne 0) { throw "Project initialization failed: $LASTEXITCODE" }
try {
  node bin/nyerast.js build $project
  if ($LASTEXITCODE -ne 0) { throw "PDF/DOCX build failed: $LASTEXITCODE" }
  if (-not (Test-Path (Join-Path $project "Document.pdf")) -or -not (Test-Path (Join-Path $project "Document.docx"))) {
    throw "Build outputs are missing"
  }
} finally {
  Remove-Item $project -Recurse -Force -ErrorAction SilentlyContinue
}

node tests/test_mcp.js
```

---

## 3. macOS

GitHub Actions executes `macos-validation` on `macos-latest`. To run locally:

```sh
brew install pandoc typst imagemagick poppler lua
./tests/test.sh
node tests/test_engine.js
python3 scripts/test_scripts.py
node tests/test_mcp.js
./examples/build_examples.sh
```

---

## 4. Release Pass Criteria

- Full Linux Nix suite (`./tests/test.sh`, `test_engine.js`, `test_mcp.js`, `test_scripts.py`, `validate-preset.py --all`, and all 5 example builds in `examples/build_examples.sh`) passes 100%.
- Windows PowerShell parity job validates presets, runs unit and MCP integration tests, and builds `Document.pdf` + `Document.docx`.
- macOS hosted runner job passes 100%.
- `npm pack --dry-run` includes `bin/`, `lib/`, `scripts/`, `locales/`, `presets/`, `templates/default/`, `completions/`, `docs/`, and `.agents/skills/nyerast/` with zero stale mirrors or private coursework.
- External transient network failures (Crossref DOI lookups or package registries) are logged separately and never treated as passing.

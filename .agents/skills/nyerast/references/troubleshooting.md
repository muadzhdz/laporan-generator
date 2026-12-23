# Troubleshooting Guide

Common issues, diagnostic messages, and fixes when running **Nyerast**.

---

## 1. Invalid `output_name` Rejected

### Symptom
```text
Error: Invalid output_name '../escape': path separators, traversal sequences, colons, and control characters are not allowed.
```

### Cause
`metadata.yml` sets `output_name` to a path containing `/`, `\`, `..`, `:`, control characters, `.`, or an empty stem.

### Fix
Use a plain filename stem (no directory path or extension):
```yaml
output_name: "MyThesis"
```
Nyerast will generate `MyThesis.pdf`, `MyThesis.docx`, and `dist/MyThesis-Bundle.zip`.

---

## 2. Missing Toolchain Binaries (`pandoc`, `typst`, `python`, `magick`)

### Symptom
```text
[ERROR] Missing required dependency: pandoc / typst
```

### Fix
1. Run `nyerast doctor` to inspect detected binary paths and versions.
2. Run `nyerast setup` (Linux/macOS/Windows) or install dependencies via Nix (`nix develop`) / Homebrew (`brew install pandoc typst imagemagick poppler`).
3. **Windows `PATH`**: After running `scripts/setup-deps.ps1`, open a fresh terminal session so updated `PATH` entries take effect.

---

## 3. ImageMagick Security Policy Error (Linux)

### Symptom
```text
convert-im6.q16: attempt to perform an operation not allowed by the security policy 'PDF'
```

### Fix
1. Edit `/etc/ImageMagick-6/policy.xml` (or `/etc/ImageMagick-7/policy.xml`):
   ```xml
   <policy domain="coder" rights="read|write" pattern="PDF" />
   ```
2. Save and re-run `nyerast build`.

---

## 4. Missing Font Warning in Typst

### Symptom
```text
warning: font 'Times New Roman' not found, falling back to default
```

### Cause
Typst only resolves fonts bundled inside its binary (`Libertinus Serif`, `DejaVu Sans Mono`, `New Computer Modern`) plus fonts installed on the host OS.

### Fix
- Keep `font_family: "Libertinus Serif"` in your preset for portable Times-like academic typography, or install the custom font on your OS and confirm with `typst fonts`.

---

## 5. Raw Typst Syntax Error in `cover.md`

### Symptom
```text
error: expected `)`, found `]`
  ┌─ cover.md:12:1
```

### Fix
Inspect the ````{=typst}` block inside `cover.md`. Ensure it matches the current Nyerast template variables (`#toc-title`, `#lof-title`, `#lot-title`, `opt-list-of-figures`, `opt-list-of-tables`). Note that Typst 0.13+ removed `ns.first()` in favor of `ns.at(0)`.

---

## 6. Undefined Citation Warning

### Symptom
```text
[WARNING] Citeproc: citation 'he2016deep' not found
```

### Fix
- Use Pandoc syntax `[@he2016deep]` (not LaTeX `\cite{he2016deep}`).
- Ensure the exact citekey exists in `references.bib` (run `nyerast doctor` to list all missing and orphan keys).

---

## 7. Writing-Pattern Heuristic Score Exceeds Threshold

### Symptom
```text
FAIL: Max writing-pattern score (28) exceeds strict threshold (15)
```

### Cause
`nyerast audit --strict` flagged low sentence-length variance, repetitive phrasing, or high-frequency cliché patterns. This heuristic is **not** an AI detector or authorship proof.

### Fix
1. Run `nyerast audit --json` to inspect flagged phrases and per-file `pattern_score`.
2. Vary sentence length naturally and replace vague filler phrases with concrete data, mechanisms, or citations (see [docs/prompt.md](prompt.md)).

---

## 8. Crossref DOI Verification Timeout or Offline Mode

### Symptom
```text
[WARN] Invalid DOI or unreachable server (HTTP 404 / Timeout)
```

### Fix
1. Store bare DOIs in `references.bib` (`doi = {10.1109/CVPR.2016.90}` without `https://doi.org/`).
2. In air-gapped or offline environments, run:
   ```sh
   nyerast citations verify --offline
   ```

---

## 9. MCP Server Connection Issues (`nyerast mcp`)

### Fix
1. Verify Node.js 18+ is on your default `PATH`.
2. Re-sync host configurations with `npx nyerast sync-hosts`.
3. Remove legacy `laporan-generator` MCP registrations cleanly via `npx nyerast uninstall` before re-running `npx nyerast sync-hosts`.
4. Confirm `nyerast mcp` writes only JSON-RPC 2.0 frames to `stdout` (any manual test can pipe an `initialize` request over stdio or run `node tests/test_mcp.js`).
5. **Protocol Version Negotiation**: Nyerast's MCP server targets the stdio `initialize` handshake and supports protocol versions `2024-11-05`, `2025-03-26`, and `2025-06-18`, falling back to `2024-11-05` if an unknown or omitted client version is sent (native `server/discover` support is planned for `v0.2.0` once MCP hosts widely adopt it).

---

## 10. Customizing Bundled Templates Locally

Thin workspaces created by `nyerast init` do not copy `template.typ` or `docx.lua`. To customize them locally without overwriting your chapters or `metadata.yml`, run:

```sh
nyerast init . --eject-template
```

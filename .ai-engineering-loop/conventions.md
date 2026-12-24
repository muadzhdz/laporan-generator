# Project Conventions — Nyerast

## Code Standards
- **Zero Runtime Dependencies**: Keep `package.json` free of external runtime npm dependencies; rely strictly on Node.js 18+ and Python 3 standard libraries.
- **Cross-Platform Parity**: Keep build, preset, clean, view, watch, and init orchestration in `lib/*.js` with no `shell: true` subprocess spawns.
- **No Inline Comments in Product JS (C-26)**: Express intent through clear identifiers, small functions, and tests inside `lib/*.js` and `bin/*.js`.
- **File Naming**: kebab-case for scripts, docs, and presets; snake_case for GitHub issue templates and Python functions; camelCase for JS functions.
- **Error Handling**: Propagate explicit non-zero exit codes from CLI commands; distinguish timeouts (`ETIMEDOUT`) from spawn failures; zero empty catch blocks hiding data loss.
- **OOXML Discipline**: Mutate DOCX XML exclusively through `xml.etree.ElementTree` AST in `scripts/finalize-docx.py` (never `re.sub` XML rewriting), preserving every root `xmlns:*` declaration and `mc:Ignorable`.

## Mandatory Invariants
- **Single Source of Truth**: Never edit mirrored files in `.agents/skills/nyerast/references/`, `resources/`, `scripts/`, or `locales/` directly; run `node -e "require('./lib/sync-hosts').syncInternalResources(process.cwd())"` after changing canonical files.
- **Author Data Safety**: Never overwrite author prose (`metadata.yml`, `cover.md`, `chapters/`, `references.bib`) on `--force` alone; require explicit `--overwrite-author-files` (or MCP `overwrite_author_files: true`).
- **Non-Mutating Python Tools**: Never call `os.chdir()` globally inside reusable Python modules (`scripts/report-doctor.py`), and always guard `os.path.relpath` against cross-drive `ValueError` on Windows.
- **MCP Security Boundaries**: Enforce `resolveWithinDirectory`, safe `output_name` validation, explicit `cwd: targetDir`, subprocess timeouts, output size caps, and HTTPS-only external requests.

## Forbidden Anti-Patterns
- Zero speculative TODOs, orphan dead files, or stale `laporan-generator` / `build.sh` / `Laporan.pdf` references in active code, Docker/hooks/completions, or docs.
- Never commit private secrets, coursework, or untracked local AEL runtime state.
- Do not make unsolicited renovations outside the active Goal Contract scope.

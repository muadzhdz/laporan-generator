# Getting Started: Zero to Publication-Ready Document (Nyerast v0.1.0)

Welcome to **Nyerast** — a zero-dependency Node.js CLI and native MCP server that compiles modular Markdown into **Typst PDF** and **Microsoft Word (OpenXML DOCX)** across Linux, macOS, and Windows.

---

## 1. Choose Your Workflow

| Path | Prerequisites | Best For |
| :--- | :--- | :--- |
| **[A. npx / Global CLI](#option-a-npx--global-cli-recommended)** | Node.js 18+, Pandoc, Typst, Python 3, ImageMagick | Authors building theses, reports, or papers in any directory |
| **[B. Native MCP Server](#option-b-native-mcp-server-for-ai-agents)** | Antigravity / Claude Code / Codex CLI / OpenCode / Kiro / Grok | AI agents scaffolding, grounding citations, auditing, and compiling autonomously |
| **[C. Nix Flake](#option-c-nix-flake-reproducible-toolchain)** | Nix (`nix develop`) | Isolated Linux/macOS toolchain with pinned Pandoc, Typst, Python, ImageMagick, and Poppler |
| **[D. Docker Container](#option-d-docker-container)** | Docker Desktop / Engine | Building documents without installing local typesetting binaries |

---

## Option A: npx / Global CLI (Recommended)

### 1. Initialize a Thin Workspace
```sh
# Global English thesis (1.5in left binding margin, Roman chapters, APA)
npx nyerast init my-thesis --preset thesis

# Or IEEE research paper (IMRaD, page-1 article header, IEEE numeric citations)
npx nyerast init ieee-paper --preset ieee-paper

# Or an Indonesian regional thesis preset (auto-sets lang: "id")
npx nyerast init skripsi-saya --preset ui-skripsi

cd my-thesis
```

### 2. Generated Workspace Structure (Thin Init)
By default, `nyerast init` copies **only author content** — no clutter of build scripts or template internals:

```text
my-thesis/
├── metadata.yml       # Title, authors, institution, preset, lang, output_name, opt-in flags
├── cover.md           # Preface and localized front-matter transitions (skipped in journal mode)
├── chapters/          # Modular Markdown chapters (naturally sorted, any filename)
│   ├── chapter1-introduction.md
│   ├── chapter2-literature-review.md
│   ├── chapter3-methodology.md
│   ├── chapter4-results.md
│   └── chapter5-conclusion.md
├── references.bib     # BibTeX citation database
└── logo.jpg           # Institution logo for the cover page
```

Need to customize `template.typ`, `docx.lua`, `reference.docx`, or CSL files locally? Eject them at any time without overwriting your existing prose or `metadata.yml`:

```sh
nyerast init . --eject-template
```

### 3. Pre-Compilation Quality Checks
```sh
# 1. Check dependencies, Markdown syntax, local images, and citation keys
nyerast doctor

# 2. Verify DOI reachability and metadata against Crossref (add --offline when air-gapped)
nyerast citations verify

# 3. Review writing-pattern heuristics (sentence variance & clichés; not an AI detector)
nyerast audit --strict
```

### 4. Compile PDF & Word DOCX
```sh
# Build both Document.pdf and Document.docx (or <output_name>.{pdf,docx})
nyerast build

# Build a single format
nyerast pdf
nyerast docx

# Open the compiled PDF in your default viewer
nyerast view

# Auto-rebuild PDF while editing chapters
nyerast watch
```

---

## Option B: Native MCP Server (For AI Agents)

Register Nyerast automatically in detected local AI hosts (**Antigravity**, **Claude Code**, **Codex CLI**, **OpenCode**, **Kiro**, **Grok**):

```sh
npx nyerast sync-hosts
```

Or add the stdio MCP server manually to JSON-based MCP clients (Claude Desktop, Cursor, Windsurf, etc.):

```json
{
  "mcpServers": {
    "nyerast": {
      "command": "npx",
      "args": ["-y", "nyerast", "mcp"]
    }
  }
}
```

For **OpenAI Codex CLI** (`~/.codex/config.toml`), `npx nyerast sync-hosts` writes `[mcp_servers.nyerast]` and syncs `~/.codex/skills/nyerast/` automatically:

```toml
[mcp_servers.nyerast]
command = "npx"
args = ["-y", "nyerast", "mcp"]
```

### Available Native MCP Tools
- `nyerast_init`: Scaffold a workspace (`preset`, `title`, `author_name`, `author_id`, `institution`, `eject_template`).
- `nyerast_presets`: List or inspect all 18 global & regional presets.
- `nyerast_citations`: Search Crossref for real DOIs, fetch BibTeX, add entries safely without duplicates, and validate `references.bib`.
- `nyerast_verify_citations`: Audit DOI reachability and metadata (online or `--offline`).
- `nyerast_doctor`: Inspect project structure, local assets, syntax, and citation keys.
- `nyerast_audit`: Run heuristic writing-pattern checks (`pattern_score`; not an AI detector).
- `nyerast_stats`: Compute word count, chapters, tables, equations, citations, and estimated pages.
- `nyerast_import`: Extract `.docx`/`.txt`/`.md` natively, or `.pdf`/`.pptx`/`.xlsx` when optional `pip install markitdown` is installed.
- `nyerast_build`: Compile `Document.pdf` and `Document.docx` (or configured `output_name`).

---

## Option C: Nix Flake (Reproducible Toolchain)

```sh
nix develop
node bin/nyerast.js build templates/default
```

---

## Option D: Docker Container

```sh
docker compose run --rm nyerast
```

---

## 2. Document Modes & Localization

### Document Modes (`doc_type`)
- **Thesis / Report (`doc_type: "thesis"`, default)**: Cover Page → Approval Sheet *(opt-in)* → Abstract *(opt-in)* → Preface → Table of Contents → List of Figures/Tables *(opt-in)* → Body Chapters (Arabic pages `1, 2, 3`) → References.
- **Journal Article (`doc_type: "journal"`)**: Page 1 renders Title, Authors, Affiliations, Emails, Abstract, and Keywords directly above Section 1 (`1. INTRODUCTION`, `2. METHODS`, ...). Separate cover, preface, and TOC are automatically skipped.

### Output Language (`lang`) & Custom Filenames (`output_name`)
- **Precedence**: `metadata.yml` > active preset > `en` (`locales/doc/en.yml`).
- Set `lang: "en"` for English labels (`CHAPTER I`, `TABLE OF CONTENTS`, `REFERENCES`, `Figure`, `Table`) or `lang: "id"` for Indonesian labels (`BAB I`, `DAFTAR ISI`, `DAFTAR PUSTAKA`, `Gambar`, `Tabel`).
- Set `output_name: "MyThesis"` in `metadata.yml` to compile `MyThesis.pdf` and `MyThesis.docx` instead of `Document.pdf` and `Document.docx`. Path separators and traversal sequences are strictly rejected.

---

## 3. Next Steps

- [Preset Guide](preset-guide.md) — Compare all 18 global & Indonesian presets or scan a guideline PDF.
- [Metadata Schema](metadata-schema.md) — Every supported `metadata.yml` field and opt-in block.
- [AI Authoring & Humanizer Prompt](prompt.md) — 4-pass anti-AI-slop academic writing protocol for AI agents.
- [Markdown Syntax Cheatsheet](syntax-cheatsheet.md) — Citations, tables, figures, equations, and cross-engine tips.
- [Troubleshooting](troubleshooting.md) — Toolchain, font, LibreOffice, Windows `PATH`, and MCP diagnostics.
- [Migrating from `laporan-generator`](migrations/from-laporan-generator.md) — Upgrade checklist for `v4.x` projects.

---
name: nyerast
description: >-
  Academic Document & Thesis Generator (Markdown to Typst PDF + OpenXML DOCX) with native MCP Tools for AI Agents.
  Use when scaffolding, drafting, auditing, verifying citations, or compiling academic documents, theses, reports, or journal papers.
---

# Nyerast: AI-Native Academic Document Engine

This skill enables AI agents (Antigravity, Claude Code, Cursor, OpenCode, Kiro) to scaffold, author, humanize, audit, verify citations, and compile publication-grade academic documents using **Typst (PDF)** and **Pandoc + OpenXML (DOCX)** through **Native Model Context Protocol (MCP)** tools.

> [!CRITICAL]
> **MODULAR MARKDOWN ARCHITECTURE**:
> - Never write raw Typst files from scratch or import external `@preview/*` packages.
> - Keep modular workspace files: `metadata.yml`, `cover.md`, `chapters/*.md`, and `references.bib`.
> - Only customize bundled templates (`template.typ`, `docx.lua`, `reference.docx`, CSL files) after explicitly ejecting them via `--eject-template` or `nyerast_init({ eject_template: true })`.

## Native MCP Tools & CLI Commands

Prefer native MCP tools whenever available:

| Action | Native MCP Tool | CLI Command |
| :--- | :--- | :--- |
| **Initialize Workspace** | `nyerast_init({ target_dir, preset, title, author_name, author_id, institution, eject_template })` | `npx nyerast init <dir> --preset <id>` |
| **Inspect Presets** | `nyerast_presets({ action: "list" \| "get", preset_name })` | `nyerast preset list` / `show <id>` |
| **Search & Add Citations** | `nyerast_citations({ action: "search_doi" \| "get_bibtex" \| "add_citation" \| "validate" })` | Edit `references.bib` |
| **Verify Citation DOIs** | `nyerast_verify_citations({ bib_file, offline })` | `nyerast citations verify` |
| **Health Audit** | `nyerast_doctor({ target_dir })` | `nyerast doctor --json` |
| **Writing Pattern Audit** | `nyerast_audit({ target_dir, strict })` | `nyerast audit --strict --json` |
| **Document Statistics** | `nyerast_stats({ target_dir })` | `nyerast stats --json` |
| **Import External Docs** | `nyerast_import({ source_file, target_dir })` | `nyerast import <file>` |
| **Compile PDF & DOCX** | `nyerast_build({ target_dir, format: "all" \| "pdf" \| "docx" })` | `nyerast build` |

## Presets, Localization & Output Naming

- **Global English presets (`lang: "en"`)**: `standard`, `academic-standard`, `thesis`, `ieee-paper`, `apa7-paper`.
- **Indonesian regional presets (`lang: "id"`)**: `skripsi-4433`, `ui-skripsi`, `itb-ta`, `ugm-skripsi`, `its-skripsi`, `unpad-skripsi`, `ub-skripsi`, `undip-skripsi`, `unair-skripsi`, `ipb-ppki`, `telkom-ta`, `jurnal-uajy`, `jurnal-standar`.
- **Outputs**: Defaults to `Document.pdf` and `Document.docx`; override cleanly via `output_name` in `metadata.yml`.

## Humanizer Anti-AI-Slop Writing Discipline

Follow the 4-pass protocol in `references/prompt.md`:
1. **Voice & Checkability**: Ground every claim in `[@citekey]` or workspace data; mark missing measurements `[TODO: measure/verify]` rather than fabricating metrics or citations.
2. **Scrub AI Tells (EN + ID)**: Eliminate inflated puffery, forced Rule-of-Three triads, negative parallelisms (*"not merely X, but Y"*), synonym cycling, em-dash overuse, bold-lead-in bullet spam, mechanical paragraph transitions, and cliché clusters.
3. **Adversarial Self-Critique**: Re-read each drafted chapter, rewrite AI-sounding or unverified spans without altering facts or citekeys, then verify with `nyerast_audit --strict` (heuristic writing-pattern score, not an AI detector).

## Standard Workflow

1. **Intake & Preset**: Confirm genre (`thesis` vs `journal`), language (`lang: "en" | "id"`), opt-in front-matter (`list_of_figures`, `list_of_tables`, `approval`, abstracts), and preset (`nyerast_presets`).
2. **Initialize**: Run `nyerast_init` and populate `metadata.yml`.
3. **Author & Cite**: Draft modular chapters in `chapters/*.md`, ground references via `nyerast_citations`, and run the Humanizer self-critique pass.
4. **Verify**: Run `nyerast_doctor`, `nyerast_verify_citations`, and `nyerast_audit`.
5. **Compile**: Run `nyerast_build` to produce `Document.pdf` and `Document.docx` (or `<output_name>.{pdf,docx}`), then summarize metrics via `nyerast_stats`.

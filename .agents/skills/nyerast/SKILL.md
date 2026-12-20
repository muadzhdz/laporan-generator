---
name: nyerast
description: >-
  Academic Document & Thesis Generator (Markdown to Typst PDF + OpenXML DOCX) with native MCP Tools for AI Agents.
  Use when scaffolding, drafting, auditing, verifying citations, or compiling academic documents, theses, reports, or journal papers.
---

# Nyerast: AI-Native Academic Document Engine

This skill enables AI agents (Antigravity, Claude Code, Cursor, OpenCode, Kiro) to scaffold, author, audit, verify citations, and compile publication-grade academic documents using **Typst (PDF)** and **Pandoc + OpenXML (DOCX)** through **Native Model Context Protocol (MCP)** tools.

> [!CRITICAL]
> **MODULAR MARKDOWN ARCHITECTURE**:
> - Do not write raw Typst files from scratch or import external `@preview/*` packages.
> - Do not create monolithic single-file manuscripts.
> - Keep clean modular files: `metadata.yml`, `cover.md`, `chapters/*.md`, and `references.bib`.

## Native MCP Tools & CLI Commands

Prefer native MCP tools whenever available:

| Action | Native MCP Tool | CLI Command |
| :--- | :--- | :--- |
| **Initialize Workspace** | `nyerast_init({ preset, title, author_name, author_id, institution })` | `npx nyerast init` |
| **Health Audit** | `nyerast_doctor({ target_dir })` | `nyerast doctor --json` |
| **Writing Pattern Audit** | `nyerast_audit({ target_dir, strict })` | `nyerast audit --strict` |
| **Verify Citation DOIs** | `nyerast_verify_citations({ bib_file, offline })` | `nyerast citations verify` |
| **Document Statistics** | `nyerast_stats({ target_dir })` | `nyerast stats --json` |
| **Inspect Presets** | `nyerast_presets({ action: "list" \| "get", preset_name })` | `nyerast preset list` |
| **Search & Add Citations** | `nyerast_citations({ action: "search_doi" \| "get_bibtex" \| "add_citation" \| "validate" })` | Edit `references.bib` |
| **Import External Docs** | `nyerast_import({ source_file, target_dir })` | `nyerast import <file>` |
| **Compile PDF & DOCX** | `nyerast_build({ target_dir, format: "all" \| "pdf" \| "docx" })` | `nyerast build` |

## Standard Workflow

1. **Discover & Configure**: Choose document type (`thesis` / `report` / `journal`) and preset (`nyerast_presets`).
2. **Initialize**: Run `nyerast_init` and populate `metadata.yml`.
3. **Author & Cite**: Write clean Markdown in `chapters/` and cite entries from `references.bib` using `[@citekey]`.
4. **Audit & Verify**: Run `nyerast_doctor`, `nyerast_verify_citations`, and `nyerast_audit`.
5. **Compile**: Run `nyerast_build` to produce both `Laporan.pdf` and `Laporan.docx`.

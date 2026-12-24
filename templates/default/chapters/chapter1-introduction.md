# Introduction

## Background

Academic writing requires rigorous attention to both scientific content and institutional layout conventions. Traditional WYSIWYG word processors often tangle content authoring with manual formatting, causing inconsistent margins, broken cross-references, and difficult version control across collaborative teams [@gruber2004markdown; @lamport1994latex].

Modern markup-driven publishing pipelines separate prose from presentation. By combining CommonMark Markdown [@commonmark2021], Pandoc [@pandoc2024], and the Typst typesetting engine [@typst2024], authors can write plain-text manuscripts that compile deterministically to publication-grade PDF and Microsoft Word (DOCX) deliverables [@iso2021openxml].

## Problem Statement

Based on common challenges in academic document production, this work addresses three core questions:

1. How can a single plain-text Markdown workspace produce consistent PDF and DOCX deliverables without duplicating formatting logic?
2. How can institutional style guidelines be encoded declaratively as reusable presets across multiple languages?
3. How can automated diagnostics verify citations, word counts, and structural integrity before submission?

## Objectives

The primary objectives of the Nyerast publishing pipeline are:

- Establish a zero-dependency cross-platform orchestration engine running identically on Linux, macOS, and Windows.
- Provide declarative layout presets and localized document labels (`en` default and `id` regional support).
- Enforce deterministic dual-tier page numbering (lower Roman numerals for front matter, Arabic numerals starting at 1 for body chapters).

## Scope

This technical report documents the end-to-end compilation architecture, typesetting engines, automated quality checks, and verification benchmarks for both Typst PDF and OpenXML DOCX outputs.

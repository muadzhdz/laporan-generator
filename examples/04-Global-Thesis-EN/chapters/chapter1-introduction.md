# INTRODUCTION

## Problem Background

Graduate researchers frequently maintain two parallel copies of the same manuscript: a LaTeX source tree for high-resolution PDF typography [@knuth1984texbook; @lamport1994latex] and a Microsoft Word file for supervisory review. Manual synchronization between these formats introduces reference drift, mismatched figure captions, and broken page numbering.

Plain-text Markdown coupled with Pandoc [@pandoc2024manual] removes structural duplication by separating prose, citations, and mathematical notation from backend rendering. Replacing multi-pass LaTeX builds with Typst [@typst2025docs] shortens local compilation times while keeping institutional geometry programmable.

## Research Objectives

This study evaluates three properties of a unified dual-engine publishing architecture:

1. **Structural parity**: matching chapter numbering, bibliography entries, and margin geometry between PDF and DOCX outputs.
2. **Compilation latency**: measuring cold and incremental build times on multi-chapter manuscripts.
3. **Auditability**: verifying citation integrity and structural compliance automatically before submission.

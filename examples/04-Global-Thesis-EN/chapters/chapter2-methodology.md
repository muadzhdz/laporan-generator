# METHODOLOGY

## Pipeline Architecture

Every manuscript stores metadata in `metadata.yml`, bibliographic entries in `references.bib`, and chapter prose in `chapters/*.md`. During PDF compilation, Pandoc merges locale strings, preset variables, and chapter Markdown into a Typst document that Typst renders in a single pass [@pandoc2024manual; @typst2025docs].

During DOCX compilation, Pandoc executes a Lua filter to inject cover elements and dual-section boundaries, followed by an OpenXML ElementTree post-processor that synchronizes margins, table of contents styles, and Roman-to-Arabic page numbering.

## Evaluation Metrics

We measure build latency $T_{\text{build}}$ across five runs per manuscript size and verify structural parity using deterministic text extraction checks:

$$
\bar{T}_{\text{build}} = \frac{1}{N} \sum_{i=1}^{N} t_i
$$

: Benchmark Configuration Across Output Targets {#tbl:bench-config}

| Target Engine | Output Format | Styling Mechanism | Post-Processing |
| :--- | :--- | :--- | :--- |
| Typst 0.15+ | PDF | `template.typ` + YAML preset | None required |
| Pandoc 3.7+ | DOCX | `reference.docx` + `docx.lua` | ElementTree OpenXML |

# Literature Review

## Markup-Based Typesetting Systems

Early programmatic typesetting was pioneered by TeX [@knuth1984texbook] and popularized across academia through LaTeX [@lamport1994latex]. While LaTeX delivers high typographic quality, its multi-pass compilation times and verbose macro syntax introduce steep onboarding barriers for non-specialist authors.

Typst [@typst2024] modernizes programmatic typesetting with an incremental compiler, clean scripting syntax, and millisecond-scale rendering. Paired with Pandoc [@pandoc2024], Markdown manuscripts can target Typst for rapid PDF production while retaining compatibility with institutional DOCX workflows.

## Universal Document Conversion and Filters

Pandoc transforms Markdown into an Abstract Syntax Tree (AST) that can be programmatically inspected and rewritten via Lua filters [@krewinkel2020pandoc]. This mechanism enables custom heading numbering, localized cover pages, and native Table of Contents generation for Office Open XML documents [@iso2021openxml].

## Citation Standards and Reproducible Environments

Academic publications rely on consistent citation formatting such as APA 7th Edition [@apa2020manual] or IEEE numeric styles via CSL processors. Reproducible build environments built with Nix [@dolstra2004nix] and containerization with Docker [@merkel2014docker] ensure identical typography across local workstations and CI runners.

| Engine / Tool | Primary Role | Output Target | Key Advantage |
| :--- | :--- | :--- | :--- |
| Pandoc | AST parsing and citeproc | Typst / DOCX | Extensible Lua filter pipeline |
| Typst | Incremental typesetting | PDF | Sub-second compilation speed |
| OpenXML Post-Processor | Section & page-number sync | DOCX | Native Word/LibreOffice parity |
| ImageMagick | PNG alpha flattening | Pre-build assets | Clean opaque raster rendering |

: Summary of core tools in the multi-engine publishing pipeline.

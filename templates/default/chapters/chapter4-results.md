# Results and Discussion

## Dual-Format Output Parity

Both `Document.pdf` and `Document.docx` render identical structural hierarchies from the same Markdown source files. Front-matter pages use lower Roman numerals (`i`, `ii`, `iii`), while Chapter I resets numbering to Arabic numeral `1` and continues uninterrupted through the References section.

![Institutional emblem rendered inside the multi-engine workspace.](logo.jpg){width=2.5cm}

## Build Performance Comparison

Measured on Linux workstations with Nix [@dolstra2004nix] and standard system libraries [@love2010kernel], the Typst PDF pipeline compiles multi-chapter manuscripts significantly faster than legacy LaTeX toolchains while maintaining reproducible typography.

| Stage | Target Format | Typical Runtime | Post-Processing |
| :--- | :--- | :--- | :--- |
| Asset staging | PDF & DOCX | < 50 ms | PNG alpha flattening |
| Pandoc + Typst | `Document.pdf` | ~ 0.6 s | Native Typst outline |
| Pandoc + `docx.lua` | `Document.docx` | ~ 0.8 s | ElementTree + `PAGEREF` cache |

: Representative build stages and execution profile.

## Diagnostic and MCP Integration

The native Model Context Protocol (MCP) server exposes workspace initialization, diagnostics, statistics, citation verification, and compilation as structured JSON-RPC 2.0 tools. All filesystem paths are strictly confined to the target document workspace to prevent path traversal or symlink escape.

# Methodology

## Multi-Engine Compilation Pipeline

The build pipeline processes Markdown chapters in natural sort order and stages all required assets inside an isolated temporary workspace. Metadata layers are evaluated in strict precedence:

1. Document locale file (`locales/doc/en.yml` or `locales/doc/id.yml`).
2. Active formatting preset (`presets/<preset>.yml`).
3. Project-specific overrides in `metadata.yml`.

```text
metadata.yml + cover.md + chapters/*.md + references.bib
                     |
          [ Nyerast Node.js Engine ]
             /                   \
   [ Pandoc + Typst ]    [ Pandoc + docx.lua ]
            |                     |
      Document.pdf      [ ElementTree OpenXML ]
                                  |
                            Document.docx
```

## Layout Geometry and Quantitative Metrics

Page margins are specified declaratively in centimeters (`top`, `bottom`, `left`, `right`) and converted into OpenXML twips for DOCX parity using:

$$
\text{twips} = \left\lfloor \text{cm} \times \frac{1440}{2.54} + 0.5 \right\rfloor
$$

For example, a standard $2.5\text{ cm}$ margin converts cleanly to $1417\text{ twips}$, guaranteeing identical text block widths between PDF and DOCX outputs [@imagemagick2024].

## Automated Verification Strategy

Every compilation pass is validated by deterministic unit and integration tests covering:

- YAML metadata parsing, natural chapter sorting, and strict `output_name` path validation.
- ElementTree-based OpenXML section synchronization and namespace preservation.
- Automated citation key checking and writing-pattern audits across all chapters.

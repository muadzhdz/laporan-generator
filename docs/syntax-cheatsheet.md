# Academic Markdown Syntax Cheatsheet

Quick reference for Markdown syntax verified across **Nyerast's dual-engine pipeline** (Typst PDF and Pandoc/OpenXML DOCX).

---

## 1. Citations & Bibliography (BibTeX — APA & IEEE)

Store entries in `references.bib` (use `nyerast_citations` via MCP to fetch real Crossref BibTeX). The citation format follows your active preset or `csl` (`apa.csl` or `ieee.csl`):

| Markdown Syntax | Rendered Output (APA) | Rendered Output (IEEE) | Usage |
| :--- | :--- | :--- | :--- |
| `[@knuth1984texbook]` | (Knuth, 1984) | [1] | Standard parenthetical / numeric citation |
| `@knuth1984texbook shows that...` | Knuth (1984) shows that... | [1] shows that... | Narrative in-sentence citation |
| `[-@knuth1984texbook]` | (1984) | [1] | Year-only suppression |
| `[@apa2020manual, p. 45]` | (APA, 2020, p. 45) | [2, p. 45] | Citation with page locator |
| `[@apa2020manual; @pandoc2024]` | (APA, 2020; Pandoc, 2024) | [2], [3] | Multiple citations |

---

## 2. Headings & Automatic Numbering

Never type manual chapter or section numbers. Typst and `docx.lua` number headings automatically based on your active preset and locale (`CHAPTER I` / `BAB I` / `1.`):

```markdown
# INTRODUCTION
Level 1 becomes "CHAPTER I INTRODUCTION" (en), "BAB I INTRODUCTION" (id), or "1. INTRODUCTION" (journal).

## Problem Background
Level 2 becomes "1.1 Problem Background" (or "1.1." when heading_sub_dot: true).

### Threat Model
Level 3 becomes "1.1.1 Threat Model".

# PREFACE {-}
Append `{-}` or `{.unnumbered}` for unnumbered front-matter headings.
```

---

## 3. Figures & Images

Place local images in `images/` (legacy `gambar/` is also supported) and reference existing files on disk:

```markdown
![Dual-Engine Publishing Architecture](images/architecture.png){#fig:arch width=80%}
```

- **Localized Automatic Numbering**: Renders as `Figure 1.1: ...` (`lang: "en"`) or `Gambar 1.1: ...` (`lang: "id"`).
- **Supported Formats**: `.png`, `.jpg`, `.jpeg`, `.webp`.
- **Alpha Channel Normalization**: `lib/build.js` flattens transparent PNGs automatically via ImageMagick when available.

---

## 4. Formal Tables

Use standard Pandoc pipe tables with a caption prefixed by `:`:

```markdown
: Cross-Platform Support Matrix {#tbl:platforms}

| Platform | Minimum Version | Support Status |
| :--- | :---: | :--- |
| Linux (Ubuntu / NixOS) | 20.04 LTS | Full (Nix flake or native) |
| macOS | Monterey 12+ | Full (Apple Silicon & Intel) |
| Windows | 10 / 11 | Full (Pure Node.js CLI) |
```

Captions automatically receive localized prefixes (`Table 1.1:` in `en`, `Tabel 1.1:` in `id`).

---

## 5. Mathematical Equations (LaTeX Math)

- **Inline Math**:
  ```markdown
  The sigmoid activation is defined as $f(x) = \frac{1}{1 + e^{-x}}$.
  ```
- **Display Math** (numbered automatically per chapter, e.g., `(1.1)`):
  ```markdown
  $$
  \text{MSE} = \frac{1}{n} \sum_{i=1}^{n} (y_i - \hat{y}_i)^2
  $$
  ```
- **Currency Symbols**: Escape literal dollar signs (`\$100` or `USD 100`) so Pandoc does not treat them as math delimiters.

---

## 6. Code Blocks

````markdown
```python
def compute_accuracy(y_true, y_pred):
    return sum(t == p for t, p in zip(y_true, y_pred)) / len(y_true)
```
````

Typst styles fenced code blocks in `DejaVu Sans Mono` with a subtle gray fill.

---

## 7. Blockquotes & Footnotes

```markdown
> "Premature optimization is the root of all evil."

Pandoc supports more than 40 markup and document formats.[^pandoc_note]

[^pandoc_note]: Created and maintained by John MacFarlane.
```

---

## 8. Cross-Engine Reliability Rules

1. **Avoid Unicode Box-Drawing Characters**: Never use `├──`, `└──`, `│`, `┌`, `┐` in prose (flagged by `nyerast doctor`). Use Markdown lists or ASCII `+---+` inside fenced code blocks.
2. **Avoid Spaces in Image Filenames**: Use hyphens (`pipeline-diagram.png`) rather than spaces (`pipeline diagram.png`).
3. **Flexible Chapter Naming**: Place chapters in `chapters/` with naturally sortable filenames (`chapter1-introduction.md`, `section1-intro.md`, or legacy `bab1-pendahuluan.md`).

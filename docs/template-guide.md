# Template, Localization & Dual-Engine Architecture Guide

Nyerast compiles a single Markdown workspace into **PDF (Typst)** and **Microsoft Word (Pandoc + OpenXML DOCX)** via a pure Node.js orchestration engine (`lib/build.js`).

---

## 1. Thin Workspaces & `--eject-template`

By default, `nyerast init` creates a thin workspace containing only author content (`metadata.yml`, `cover.md`, `chapters/*.md`, `references.bib`, `logo.jpg`). At build time, `lib/build.js` resolves `template.typ`, `docx.lua`, `reference.docx`, `apa.csl`, and `ieee.csl` directly from the installed `nyerast` package.

When a project needs custom typography, cover layouts, or Word styles, eject the bundled templates locally without overwriting existing prose or `metadata.yml`:

```sh
nyerast init . --eject-template
```

Once local copies exist in your workspace, `lib/build.js` prioritizes your local files automatically.

---

## 2. Document Localization (`locales/doc/*.yml`)

All structural labels are externalized into YAML locale files (`locales/doc/en.yml` and `locales/doc/id.yml`):

- **Resolution Precedence**: `metadata.yml` (`lang`) > active preset (`lang`) > default (`en`).
- **Path Safety**: `lib/build.js` enforces an explicit locale allowlist (`en`, `id`) before loading `locales/doc/<lang>.yml`, preventing path traversal.
- **Localized Keys**: `toc_title`, `lof_title`, `lot_title`, `reference_section_title`, `figure_supplement`, `table_supplement`, `listing_supplement`, `default_chapter_prefix`, `prepared_by_label`, `default_lecturer_label`, `approval_title`, `approval_statement`, `approval_docx_statement`, `acknowledging_label`, `id_number_prefix`, `default_supervisor_role`, `default_dean_role`.

`lib/build.js` passes the locale YAML file as the first `--metadata-file` argument to Pandoc, followed by the preset YAML and finally the user's `metadata.yml`, so any project can override individual strings cleanly.

---

## 3. PDF Engine (`templates/default/template.typ`)

### Typography & Geometry
- **Bundled Portable Fonts**: Uses `Libertinus Serif` for body prose and `DejaVu Sans Mono` for code blocks (both embedded inside the Typst binary, eliminating missing-font failures across Linux, macOS, and Windows).
- **Dynamic Presets**: Margins (`doc-margin`), font size, paragraph leading, first-line indent, chapter prefix (`CHAPTER ` vs `BAB `), Roman/Arabic chapter numbering, and cover flags are injected from the resolved preset and locale.

### Heading & Page Numbering
- **Chapter Headings**: Concatenates literal chapter prefix with `numbering("I", n)` or `numbering("1", n)` (avoiding Typst pattern collisions when passing prefix strings directly to `numbering()`).
- **Dual Page Numbering**:
  - **Front-matter** (Approval Sheet, Abstracts, Preface, TOC, LOF, LOT): lowercase Roman numerals (`i, ii, iii`) set in `template.typ` immediately after the cover page.
  - **Main body** (Chapters & References): Arabic numerals (`1, 2, 3`) reset at the end of `cover.md`.
- **Journal Mode (`doc_type: "journal"`)**: Skips the separate cover page, preface, and TOC; renders title, authors, affiliations, emails, abstracts, and keywords directly on page 1.

### Opt-In Front-Matter Gates
`cover.md` renders the Table of Contents via `#toc-title` and wraps List of Figures / List of Tables in conditional Typst `#context` blocks controlled by `opt-list-of-figures` and `opt-list-of-tables` (resolved from `list_of_figures`/`list_of_tables` with fallback to legacy `daftar_gambar`/`daftar_tabel`).

---

## 4. DOCX Engine (`docx.lua`, `finalize-docx.py`, `docx-pagenum.py`)

1. **Image Normalization**: `lib/build.js` flattens transparent PNG alpha channels in a temporary copy (using ImageMagick when available) before compilation so images render cleanly in both Typst and Word.
2. **Pandoc + `docx.lua`**: Injects localized cover pages, approval tables, abstracts, journal headers, and OpenXML section breaks using `reference.docx`.
3. **ElementTree OpenXML Post-Processing (`scripts/finalize-docx.py`)**:
   - Parses and mutates `word/document.xml` and `word/styles.xml` strictly via `xml.etree.ElementTree` (zero `re.sub` XML rewriting).
   - Preserves every root `xmlns:*` namespace declaration and `mc:Ignorable` prefix (`w:`, `r:`, `wp:`, `a:`, `pic:`, `mc:`, `w14:`, `w15:`, `wp14:`, `m:`).
   - Synchronizes preset margins into `<w:pgMar>`, aligns TOC/LOF/LOT headings in both English and Indonesian, and enforces dual Roman/Arabic section numbering.
4. **Optional Page-Number Resolution (`scripts/docx-pagenum.py`)**: When LibreOffice (`soffice`) and `pdftotext` are installed, resolves exact `PAGEREF` page numbers in the DOCX Table of Contents for both English (`TABLE OF CONTENTS`, `CHAPTER I`) and Indonesian (`DAFTAR ISI`, `BAB I`) manuscripts.
